import { Router } from 'express';
import { validate } from '../../shared/validate';
import { authenticate } from './auth.middleware';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { loginSchema, registerSchema } from './auth.schemas';
import { refreshSchema } from './auth.schemas';
import { RefreshTokenRepository } from './refreshToken.repository';
import { TokenService } from './token.service';
import { UserRepository } from './user.repository';

// THE FEATURE PLUGS ITSELF TOGETHER, right here, in four lines.
// (No central "container" file. This feature needs nothing from any other feature.)
const userRepository = new UserRepository();
const tokenService = new TokenService(new RefreshTokenRepository());
const authService = new AuthService(userRepository, tokenService);
const authController = new AuthController(authService);

export const authRoutes = Router();

// Read each line from left to right: URL -> check the body -> controller
authRoutes.post('/register', validate(registerSchema), authController.register);
authRoutes.post('/login', validate(loginSchema), authController.login);
authRoutes.post('/refresh', validate(refreshSchema), authController.refresh);
authRoutes.post('/logout', validate(refreshSchema), authController.logout);
authRoutes.get('/me', authenticate, authController.me);
