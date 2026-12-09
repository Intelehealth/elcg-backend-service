"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminAuth = exports.nurseAuth = void 0;
exports.signTestToken = signTestToken;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
/**
 * Mints an access token the way auth-gateway does, signed with the throwaway key
 * `tests/setup.ts` writes to `keys/`.
 */
function signTestToken(roles) {
    const privateKey = fs_1.default.readFileSync(path_1.default.resolve(process.cwd(), 'keys', 'jwt-private.pem'), 'utf8');
    return jsonwebtoken_1.default.sign({ data: { sessionId: 'sess', userId: 'user-1', name: 'Test Admin', roles } }, privateKey, {
        algorithm: 'RS256',
        expiresIn: '15m',
        issuer: 'elcg-auth-gateway',
        audience: 'elcg-clients',
        jwtid: 'test-jti',
    });
}
const nurseAuth = () => `Bearer ${signTestToken(['Nurse'])}`;
exports.nurseAuth = nurseAuth;
const adminAuth = () => `Bearer ${signTestToken(['Admin'])}`;
exports.adminAuth = adminAuth;
//# sourceMappingURL=tokens.js.map