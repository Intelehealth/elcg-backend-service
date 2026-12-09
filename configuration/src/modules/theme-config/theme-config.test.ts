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

const app = createApp();
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const DEFAULT_LOGO = 'assets/images/default-logo.png';

const THEME_ROWS = [
  { key: 'logo', value: DEFAULT_LOGO },
  { key: 'primary_color', value: '#2E1E91' },
  { key: 'images_with_text', value: '[]' },
  { key: 'help_tour_config', value: '[]' },
  { key: 'show_powered_by_logo', value: 'false' },
  { key: 'print_header', value: '' },
];

/** The bundle's `theme_config` entry, parsed. */
async function bundleThemeConfig(): Promise<
  Array<{ key: string; value: unknown; default_value: string }>
> {
  const row = await DicConfig.findOne({ where: { key: 'theme_config' } });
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
    key: 'theme_config',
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

describe('GET /api/theme_config/all', () => {
  it('401 without a token', async () => {
    expect((await request(app).get('/api/theme_config/all')).status).toBe(401);
  });

  it('returns every key; the slides come back parsed', async () => {
    const res = await request(app).get('/api/theme_config/all').set('Authorization', nurseAuth());
    expect(res.status).toBe(200);
    expect(res.body.theme_config).toContainEqual({ key: 'images_with_text', value: [] });
    expect(res.body.theme_config).toContainEqual({ key: 'primary_color', value: '#2E1E91' });
  });
});

describe('PUT /api/theme_config/updateThemeConfig', () => {
  it('403 for a nurse', async () => {
    const res = await request(app)
      .put('/api/theme_config/updateThemeConfig')
      .set('Authorization', nurseAuth())
      .send({ key: 'primary_color', value: '#000000' });
    expect(res.status).toBe(403);
  });

  it('updates a colour, rewrites the bundle entry unpublished and audits it', async () => {
    const res = await request(app)
      .put('/api/theme_config/updateThemeConfig')
      .set('Authorization', adminAuth())
      .send({ key: 'primary_color', value: '#1F6F78' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({ key: 'primary_color', value: '#1F6F78' });

    expect(await bundleValue('primary_color')).toBe('#1F6F78');
    expect(await bundleValue('images_with_text')).toEqual([]);
    expect(await bundleValue('print_header')).toBe('');
    expect((await bundleThemeConfig()).find((item) => item.key === 'primary_color')).toEqual({
      key: 'primary_color',
      value: '#1F6F78',
      default_value: '#2E1E91',
    });
    const entry = await DicConfig.findOne({ where: { key: 'theme_config' } });
    expect(entry?.published).toBe(false);

    const [audit] = await AuditTrail.findAll();
    expect(audit.activityType).toBe('THEME CONFIG UPDATED');
    expect(audit.description).toBe('Updated "primary_color" in theme config.');
  });

  it.each([
    ['primary_color', 'red'],
    ['show_powered_by_logo', 'yes'],
    ['logo', '../../.env'],
    ['help_tour_config', '[]'],
  ])('400 THEME_CONFIG_INVALID_VALUE for %s = %s', async (key, value) => {
    const res = await request(app)
      .put('/api/theme_config/updateThemeConfig')
      .set('Authorization', adminAuth())
      .send({ key, value });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('THEME_CONFIG_INVALID_VALUE');
  });

  it('404 THEME_CONFIG_NOT_FOUND for an unknown key', async () => {
    const res = await request(app)
      .put('/api/theme_config/updateThemeConfig')
      .set('Authorization', adminAuth())
      .send({ key: 'nope', value: 'x' });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('THEME_CONFIG_NOT_FOUND');
  });

  it('stores an uploaded logo, deletes the upload it replaces, keeps the default', async () => {
    const upload = () =>
      request(app)
        .put('/api/theme_config/updateThemeConfig')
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
      .put('/api/theme_config/updateThemeConfig')
      .set('Authorization', adminAuth())
      .field('key', 'logo')
      .attach('file', Buffer.from('hi'), { filename: 'a.txt', contentType: 'text/plain' });
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('UPLOAD_TYPE_NOT_ALLOWED');
    expect(filesIn(IMAGES_DIR).filter((f) => f.startsWith('logo-'))).toEqual([]);
  });

  it('400 for a file on a non-image key, and the upload is removed', async () => {
    const res = await request(app)
      .put('/api/theme_config/updateThemeConfig')
      .set('Authorization', adminAuth())
      .field('key', 'primary_color')
      .attach('file', PNG, { filename: 'a.png', contentType: 'image/png' });
    expect(res.status).toBe(400);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(filesIn(IMAGES_DIR).filter((f) => f.startsWith('primary_color-'))).toEqual([]);
  });

  it('never builds a file name from an unsafe key', async () => {
    const res = await request(app)
      .put('/api/theme_config/updateThemeConfig')
      .set('Authorization', adminAuth())
      .field('key', '../../escape')
      .attach('file', PNG, { filename: 'a.png', contentType: 'image/png' });
    expect(res.status).toBe(404);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(filesIn(path.resolve(PUBLIC_DIR, '..')).some((f) => f.startsWith('escape'))).toBe(false);
    expect(filesIn(IMAGES_DIR).filter((f) => f.startsWith('image-'))).toEqual([]);
  });
});

describe('slides: uploadImage + updateImagesText', () => {
  it('uploads a slide, saves the slides, deletes unused slide images but not defaults', async () => {
    const upload = await request(app)
      .put('/api/theme_config/uploadImage')
      .set('Authorization', adminAuth())
      .attach('file', PNG, { filename: 's.png', contentType: 'image/png' });
    expect(upload.status).toBe(200);
    const imagePath: string = upload.body.data.image_path;
    expect(imagePath).toMatch(/^assets\/images\/slides\/slide-\d+\.png$/);
    expect(upload.body.data).not.toHaveProperty('path');

    fs.writeFileSync(path.join(SLIDES_DIR, 'slide-orphan.png'), PNG);

    const data = [{ text: 'Welcome', image: imagePath }];
    const save = await request(app)
      .put('/api/theme_config/updateImagesText')
      .set('Authorization', adminAuth())
      .send({ data });
    expect(save.status).toBe(200);

    expect(await bundleValue('images_with_text')).toEqual(data);
    expect(filesIn(SLIDES_DIR).sort()).toEqual(['default-slide-1.svg', path.basename(imagePath)]);
  });

  it('400 when uploadImage has no file', async () => {
    const res = await request(app)
      .put('/api/theme_config/uploadImage')
      .set('Authorization', adminAuth());
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('FILE_REQUIRED');
  });

  it('an empty slide list changes nothing', async () => {
    const res = await request(app)
      .put('/api/theme_config/updateImagesText')
      .set('Authorization', adminAuth())
      .send({ data: [] });
    expect(res.status).toBe(200);
    expect(await AuditTrail.count()).toBe(0);
  });
});

describe('PUT /api/theme_config/updateHelpTour', () => {
  it('stores the tour and publishes it as a JSON string, as IH does', async () => {
    const tour = [{ step: 1, title: 'Start a visit' }];
    const res = await request(app)
      .put('/api/theme_config/updateHelpTour')
      .set('Authorization', adminAuth())
      .send({ help_tour_config: tour });
    expect(res.status).toBe(200);
    expect(await bundleValue('help_tour_config')).toBe(JSON.stringify(tour));
  });

  it('400 when help_tour_config is missing', async () => {
    const res = await request(app)
      .put('/api/theme_config/updateHelpTour')
      .set('Authorization', adminAuth())
      .send({});
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('DELETE /api/theme_config/deleteImage', () => {
  it('deletes an uploaded image', async () => {
    fs.writeFileSync(path.join(SLIDES_DIR, 'slide-1.png'), PNG);
    const res = await request(app)
      .delete('/api/theme_config/deleteImage')
      .set('Authorization', adminAuth())
      .send({ filePath: 'assets/images/slides/slide-1.png' });
    expect(res.status).toBe(200);
    expect(fs.existsSync(path.join(SLIDES_DIR, 'slide-1.png'))).toBe(false);
  });

  it.each(['../../package.json', 'configs/config-1.json', '/etc/passwd'])(
    '400 INVALID_FILE_PATH for %s',
    async (filePath) => {
      const res = await request(app)
        .delete('/api/theme_config/deleteImage')
        .set('Authorization', adminAuth())
        .send({ filePath });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_FILE_PATH');
    },
  );

  it('400 DEFAULT_IMAGE_PROTECTED for a bundled default', async () => {
    const res = await request(app)
      .delete('/api/theme_config/deleteImage')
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
