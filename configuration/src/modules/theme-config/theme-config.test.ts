import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { createApp } from '@/app';
import { sequelize } from '@/db/sequelize';
import { PUBLIC_DIR } from '@/utils/public-dir';
import { DicConfig } from '@/modules/config/config.model';
import { AuditTrail } from '@/modules/audit-trail/audit-trail.model';
import { ThemeConfig } from '@/modules/theme-config/theme-config.model';
import { IMAGES_DIR, SLIDES_DIR } from '@/modules/theme-config/theme-config.service';
import { adminAuth, nurseAuth } from '../../../tests/helpers/tokens';

/* eslint-disable @typescript-eslint/no-var-requires */
const themeSeed: {
  toBundleThemeConfig: () => Array<{ key: string; value: unknown; defaultValue: string }>;
} = require('../../db/seed-data/theme-config.cjs');
/* eslint-enable @typescript-eslint/no-var-requires */

const app = createApp();
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const DEFAULT_LOGO = 'assets/images/default-logo.png';

const THEME_ROWS = [
  { key: 'logo', value: DEFAULT_LOGO },
  { key: 'primaryColor', value: '#2E1E91' },
  { key: 'imagesWithText', value: '[]' },
  { key: 'helpTourConfig', value: '[]' },
  { key: 'showPoweredByLogo', value: 'false' },
  { key: 'printHeader', value: '' },
];

/** The bundle's `themeConfig` entry, parsed. */
async function bundleThemeConfig(): Promise<
  Array<{ key: string; value: unknown; defaultValue: string }>
> {
  const row = await DicConfig.findOne({ where: { key: 'themeConfig' } });
  return JSON.parse(row?.value ?? 'null');
}

async function bundleValue(key: string): Promise<unknown> {
  return (await bundleThemeConfig()).find((item) => item.key === key)?.value;
}

function filesIn(dir: string): string[] {
  return fs.existsSync(dir) ? fs.readdirSync(dir) : [];
}

beforeEach(async () => {
  await sequelize.sync({ force: true });
  await ThemeConfig.bulkCreate(
    THEME_ROWS.map(({ key, value }) => ({ key, value, defaultValue: value, platform: 'Both' })),
  );
  await DicConfig.create({
    key: 'themeConfig',
    type: 'array',
    value: '[]',
    defaultValue: '[]',
    published: true,
  });
  fs.rmSync(PUBLIC_DIR, { recursive: true, force: true });
  fs.mkdirSync(SLIDES_DIR, { recursive: true });
  fs.writeFileSync(path.join(PUBLIC_DIR, DEFAULT_LOGO), PNG);
  fs.writeFileSync(path.join(SLIDES_DIR, 'default-slide-1.svg'), '<svg/>');
});

afterAll(async () => {
  await sequelize.close();
});

describe('GET /api/themeConfig/all', () => {
  it('401 without a token', async () => {
    expect((await request(app).get('/api/themeConfig/all')).status).toBe(401);
  });

  it('returns every key; the slides come back parsed', async () => {
    const res = await request(app).get('/api/themeConfig/all').set('Authorization', nurseAuth());
    expect(res.status).toBe(200);
    expect(res.body.themeConfig).toContainEqual({ key: 'imagesWithText', value: [] });
    expect(res.body.themeConfig).toContainEqual({ key: 'primaryColor', value: '#2E1E91' });
  });
});

describe('PUT /api/themeConfig/updateThemeConfig', () => {
  it('403 for a nurse', async () => {
    const res = await request(app)
      .put('/api/themeConfig/updateThemeConfig')
      .set('Authorization', nurseAuth())
      .send({ key: 'primaryColor', value: '#000000' });
    expect(res.status).toBe(403);
  });

  it('updates a colour, rewrites the bundle entry unpublished and audits it', async () => {
    const res = await request(app)
      .put('/api/themeConfig/updateThemeConfig')
      .set('Authorization', adminAuth())
      .send({ key: 'primaryColor', value: '#1F6F78' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({ key: 'primaryColor', value: '#1F6F78' });

    expect(await bundleValue('primaryColor')).toBe('#1F6F78');
    expect(await bundleValue('imagesWithText')).toEqual([]);
    expect(await bundleValue('printHeader')).toBe('');
    expect((await bundleThemeConfig()).find((item) => item.key === 'primaryColor')).toEqual({
      key: 'primaryColor',
      value: '#1F6F78',
      defaultValue: '#2E1E91',
    });
    const entry = await DicConfig.findOne({ where: { key: 'themeConfig' } });
    expect(entry?.published).toBe(false);

    const [audit] = await AuditTrail.findAll();
    expect(audit.activityType).toBe('THEME CONFIG UPDATED');
    expect(audit.description).toBe('Updated "primaryColor" in theme config.');
  });

  it.each([
    ['primaryColor', 'red'],
    ['showPoweredByLogo', 'yes'],
    ['logo', '../../.env'],
    ['helpTourConfig', '[]'],
  ])('400 THEME_CONFIG_INVALID_VALUE for %s = %s', async (key, value) => {
    const res = await request(app)
      .put('/api/themeConfig/updateThemeConfig')
      .set('Authorization', adminAuth())
      .send({ key, value });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('THEME_CONFIG_INVALID_VALUE');
  });

  it('404 THEME_CONFIG_NOT_FOUND for an unknown key', async () => {
    const res = await request(app)
      .put('/api/themeConfig/updateThemeConfig')
      .set('Authorization', adminAuth())
      .send({ key: 'nope', value: 'x' });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('THEME_CONFIG_NOT_FOUND');
  });

  it('stores an uploaded logo, deletes the upload it replaces, keeps the default', async () => {
    const upload = () =>
      request(app)
        .put('/api/themeConfig/updateThemeConfig')
        .set('Authorization', adminAuth())
        .field('key', 'logo')
        .attach('file', PNG, { filename: 'mine.png', contentType: 'image/png' });

    const first = await upload();
    expect(first.status).toBe(200);
    const firstPath: string = first.body.data.value;
    expect(firstPath).toMatch(/^assets\/images\/logo-\d+\.png$/);
    expect(fs.existsSync(path.join(PUBLIC_DIR, firstPath))).toBe(true);
    expect(fs.existsSync(path.join(PUBLIC_DIR, DEFAULT_LOGO))).toBe(true);

    await new Promise((resolve) => setTimeout(resolve, 5));
    const second = await upload();
    expect(second.status).toBe(200);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(fs.existsSync(path.join(PUBLIC_DIR, firstPath))).toBe(false);
    expect(fs.existsSync(path.join(PUBLIC_DIR, second.body.data.value))).toBe(true);
    expect(await bundleValue('logo')).toBe(second.body.data.value);
  });

  it('415 for a non-image file, and nothing is written', async () => {
    const res = await request(app)
      .put('/api/themeConfig/updateThemeConfig')
      .set('Authorization', adminAuth())
      .field('key', 'logo')
      .attach('file', Buffer.from('hi'), { filename: 'a.txt', contentType: 'text/plain' });
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('UPLOAD_TYPE_NOT_ALLOWED');
    expect(filesIn(IMAGES_DIR).filter((f) => f.startsWith('logo-'))).toEqual([]);
  });

  it('400 for a file on a non-image key, and the upload is removed', async () => {
    const res = await request(app)
      .put('/api/themeConfig/updateThemeConfig')
      .set('Authorization', adminAuth())
      .field('key', 'primaryColor')
      .attach('file', PNG, { filename: 'a.png', contentType: 'image/png' });
    expect(res.status).toBe(400);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(filesIn(IMAGES_DIR).filter((f) => f.startsWith('primaryColor-'))).toEqual([]);
  });

  it('never builds a file name from an unsafe key', async () => {
    const res = await request(app)
      .put('/api/themeConfig/updateThemeConfig')
      .set('Authorization', adminAuth())
      .field('key', '../../escape')
      .attach('file', PNG, { filename: 'a.png', contentType: 'image/png' });
    expect(res.status).toBe(404);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(filesIn(path.resolve(PUBLIC_DIR, '..')).some((f) => f.startsWith('escape'))).toBe(false);
    expect(filesIn(IMAGES_DIR).filter((f) => f.startsWith('image-'))).toEqual([]);
  });
});

const saveTheme = () => request(app).put('/api/themeConfig/save').set('Authorization', adminAuth());

const publishAll = () =>
  request(app).post('/api/config/publish').set('Authorization', adminAuth()).send({});

async function themeValue(key: string): Promise<string | null | undefined> {
  return (await ThemeConfig.findOne({ where: { key } }))?.value;
}

/* Upload names carry the millisecond, so two uploads of one key need a moment apart. */
const tick = (ms = 5) => new Promise((resolve) => setTimeout(resolve, ms));

describe('PUT /api/themeConfig/save', () => {
  it('403 for a nurse', async () => {
    const res = await request(app)
      .put('/api/themeConfig/save')
      .set('Authorization', nurseAuth())
      .send({ primaryColor: '#1F6F78' });
    expect(res.status).toBe(403);
  });

  it('saves text keys, the help tour and a logo in one go, with one audit entry', async () => {
    const tour = [{ content: 'Welcome' }];
    const res = await saveTheme()
      .field('primaryColor', '#1F6F78')
      .field('helpTourConfig', JSON.stringify(tour))
      .attach('logo', PNG, { filename: 'mine.png', contentType: 'image/png' });

    expect(res.status).toBe(200);
    const logo = await themeValue('logo');
    expect(logo).toMatch(/^assets\/images\/logo-\d+\.png$/);
    expect(fs.existsSync(path.join(PUBLIC_DIR, logo as string))).toBe(true);
    expect(res.body.themeConfig).toEqual(
      expect.arrayContaining([
        { key: 'primaryColor', value: '#1F6F78' },
        { key: 'logo', value: logo },
      ]),
    );
    expect(await bundleValue('primaryColor')).toBe('#1F6F78');
    expect(await bundleValue('helpTourConfig')).toBe(JSON.stringify(tour));
    expect((await DicConfig.findOne({ where: { key: 'themeConfig' } }))?.published).toBe(false);

    const audits = await AuditTrail.findAll();
    expect(audits).toHaveLength(1);
    expect(audits[0].description).toBe(
      'Updated "primaryColor", "helpTourConfig", "logo" in theme config.',
    );
  });

  it('stores nothing when one value is invalid, and removes the upload', async () => {
    const res = await saveTheme()
      .field('appName', 'Mine')
      .field('primaryColor', 'red')
      .attach('logo', PNG, { filename: 'mine.png', contentType: 'image/png' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('THEME_CONFIG_INVALID_VALUE');
    expect(await themeValue('primaryColor')).toBe('#2E1E91');
    await tick(20);
    expect(filesIn(IMAGES_DIR).filter((f) => f.startsWith('logo-'))).toEqual([]);
  });

  it.each([
    ['a help tour that is not JSON', { helpTourConfig: '[{' }, 'THEME_CONFIG_INVALID_VALUE'],
    ['nothing to save', {}, 'NOTHING_TO_SAVE'],
    ['a key it does not take', { logo: 'assets/images/x.png' }, 'VALIDATION_ERROR'],
  ])('400 for %s', async (_name, body, code) => {
    const res = await saveTheme().send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe(code);
  });

  it('400 for a file in a part that is not an image key', async () => {
    const res = await saveTheme().attach('primaryColor', PNG, {
      filename: 'a.png',
      contentType: 'image/png',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('LIMIT_UNEXPECTED_FILE');
  });

  it('keeps a replaced logo the published branding still uses', async () => {
    await saveTheme().attach('logo', PNG, { filename: 'a.png', contentType: 'image/png' });
    const published = (await themeValue('logo')) as string;
    expect((await publishAll()).status).toBe(200);

    await tick();
    await saveTheme().attach('logo', PNG, { filename: 'b.png', contentType: 'image/png' });
    const draft = (await themeValue('logo')) as string;
    await tick();
    await saveTheme().attach('logo', PNG, { filename: 'c.png', contentType: 'image/png' });
    await tick(20);

    expect(fs.existsSync(path.join(PUBLIC_DIR, published))).toBe(true);
    expect(fs.existsSync(path.join(PUBLIC_DIR, draft))).toBe(false);
  });
});

describe('POST /api/themeConfig/discardChanges', () => {
  const discard = () =>
    request(app).post('/api/themeConfig/discardChanges').set('Authorization', adminAuth());

  it('403 for a nurse', async () => {
    const res = await request(app)
      .post('/api/themeConfig/discardChanges')
      .set('Authorization', nurseAuth());
    expect(res.status).toBe(403);
  });

  it('400 NOTHING_TO_DISCARD when nothing is pending', async () => {
    const res = await discard();
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('NOTHING_TO_DISCARD');
  });

  it('400 NOTHING_PUBLISHED when the branding was never published', async () => {
    await saveTheme().send({ primaryColor: '#1F6F78' });
    const res = await discard();
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('NOTHING_PUBLISHED');
  });

  it('goes back to the published branding and deletes the discarded upload', async () => {
    await saveTheme().send({ primaryColor: '#1F6F78' });
    expect((await publishAll()).status).toBe(200);
    const publishedEntry = await bundleThemeConfig();

    await saveTheme()
      .field('primaryColor', '#C4122F')
      .field('helpTourConfig', '[{"content":"Changed"}]')
      .attach('logo', PNG, { filename: 'b.png', contentType: 'image/png' });
    const draftLogo = (await themeValue('logo')) as string;

    const res = await discard();
    expect(res.status).toBe(200);
    expect(await themeValue('primaryColor')).toBe('#1F6F78');
    expect(await themeValue('helpTourConfig')).toBe('[]');
    expect(await themeValue('logo')).toBe(DEFAULT_LOGO);
    expect(await themeValue('imagesWithText')).toBe('[]');

    const entry = await DicConfig.findOne({ where: { key: 'themeConfig' } });
    expect(entry?.published).toBe(true);
    expect(await bundleThemeConfig()).toEqual(publishedEntry);
    const status = await request(app).get('/api/config/status').set('Authorization', adminAuth());
    expect(status.body.keys.find((k: { key: string }) => k.key === 'themeConfig')).toMatchObject({
      published: true,
      lastPublish: { version: 1 },
    });

    await tick(20);
    expect(fs.existsSync(path.join(PUBLIC_DIR, draftLogo))).toBe(false);
    expect(fs.existsSync(path.join(PUBLIC_DIR, DEFAULT_LOGO))).toBe(true);
    const [last] = await AuditTrail.findAll({ order: [['id', 'DESC']] });
    expect(last.activityType).toBe('THEME CONFIG DISCARDED');
  });
});

describe('slides: uploadImage + updateImagesText', () => {
  it('uploads a slide, saves the slides, deletes unused slide images but not defaults', async () => {
    const upload = await request(app)
      .put('/api/themeConfig/uploadImage')
      .set('Authorization', adminAuth())
      .attach('file', PNG, { filename: 's.png', contentType: 'image/png' });
    expect(upload.status).toBe(200);
    const imagePath: string = upload.body.data.imagePath;
    expect(imagePath).toMatch(/^assets\/images\/slides\/slide-\d+\.png$/);
    expect(upload.body.data).not.toHaveProperty('path');

    fs.writeFileSync(path.join(SLIDES_DIR, 'slide-orphan.png'), PNG);

    const data = [{ text: 'Welcome', image: imagePath }];
    const save = await request(app)
      .put('/api/themeConfig/updateImagesText')
      .set('Authorization', adminAuth())
      .send({ data });
    expect(save.status).toBe(200);

    expect(await bundleValue('imagesWithText')).toEqual(data);
    expect(filesIn(SLIDES_DIR).sort()).toEqual(['default-slide-1.svg', path.basename(imagePath)]);
  });

  it('400 when uploadImage has no file', async () => {
    const res = await request(app)
      .put('/api/themeConfig/uploadImage')
      .set('Authorization', adminAuth());
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('FILE_REQUIRED');
  });

  it('an empty slide list changes nothing', async () => {
    const res = await request(app)
      .put('/api/themeConfig/updateImagesText')
      .set('Authorization', adminAuth())
      .send({ data: [] });
    expect(res.status).toBe(200);
    expect(await AuditTrail.count()).toBe(0);
  });
});

describe('PUT /api/themeConfig/updateHelpTour', () => {
  it('stores the tour and publishes it as a JSON string, as IH does', async () => {
    const tour = [{ step: 1, title: 'Start a visit' }];
    const res = await request(app)
      .put('/api/themeConfig/updateHelpTour')
      .set('Authorization', adminAuth())
      .send({ helpTourConfig: tour });
    expect(res.status).toBe(200);
    expect(await bundleValue('helpTourConfig')).toBe(JSON.stringify(tour));
  });

  it('400 when helpTourConfig is missing', async () => {
    const res = await request(app)
      .put('/api/themeConfig/updateHelpTour')
      .set('Authorization', adminAuth())
      .send({});
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('DELETE /api/themeConfig/deleteImage', () => {
  it('deletes an uploaded image', async () => {
    fs.writeFileSync(path.join(SLIDES_DIR, 'slide-1.png'), PNG);
    const res = await request(app)
      .delete('/api/themeConfig/deleteImage')
      .set('Authorization', adminAuth())
      .send({ filePath: 'assets/images/slides/slide-1.png' });
    expect(res.status).toBe(200);
    expect(fs.existsSync(path.join(SLIDES_DIR, 'slide-1.png'))).toBe(false);
  });

  it.each(['../../package.json', 'configs/config-1.json', '/etc/passwd'])(
    '400 INVALID_FILE_PATH for %s',
    async (filePath) => {
      const res = await request(app)
        .delete('/api/themeConfig/deleteImage')
        .set('Authorization', adminAuth())
        .send({ filePath });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_FILE_PATH');
    },
  );

  it('400 DEFAULT_IMAGE_PROTECTED for a bundled default', async () => {
    const res = await request(app)
      .delete('/api/themeConfig/deleteImage')
      .set('Authorization', adminAuth())
      .send({ filePath: DEFAULT_LOGO });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('DEFAULT_IMAGE_PROTECTED');
    expect(fs.existsSync(path.join(PUBLIC_DIR, DEFAULT_LOGO))).toBe(true);
  });
});

describe('static assets', () => {
  it('serves theme images cross-origin, without a token', async () => {
    const res = await request(app).get(`/${DEFAULT_LOGO}`);
    expect(res.status).toBe(200);
    expect(res.headers['cross-origin-resource-policy']).toBe('cross-origin');
  });
});

describe('seeded help tour', () => {
  it("is the eZazi doctor portal's 9 steps, stored as a JSON string in the bundle", () => {
    const helpTour = themeSeed.toBundleThemeConfig().find((item) => item.key === 'helpTourConfig');
    const steps = JSON.parse(helpTour?.value as string);
    expect(helpTour?.defaultValue).toBe(helpTour?.value);
    expect(steps).toHaveLength(9);
    expect(steps[0]).toEqual({
      content:
        'Welcome to the Doctor portal. In less than 1 min, we will show you how to check labour status and give consultation to a patient.',
    });
    expect(steps.map((step: { target?: string }) => step.target)).toEqual([
      undefined,
      '#priority-cases',
      '#normal-cases',
      '#completed-cases',
      '.search-bar',
      '.header-row',
      '.table-record',
      '.user-info-wrap',
      undefined,
    ]);
  });
});
