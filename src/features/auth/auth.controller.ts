import type { Request, Response } from 'express';
import type { AuthService } from './auth.service';

// A controller reads the request, calls ONE service method, and sends the answer.
// It has no business rules and no database code.
//
// Each method is an "arrow function property" (name = async () => ...).
// That keeps `this` working when Express calls the method later.
export class AuthController {
  constructor(private authService: AuthService) {}

  register = async (req: Request, res: Response) => {
    const result = await this.authService.register(req.body);
    res.status(201).json({ success: true, data: result }); // 201 = Created
  };

  login = async (req: Request, res: Response) => {
    const result = await this.authService.login(req.body.email, req.body.password);
    res.json({ success: true, data: result });
  };

  refresh = async (req: Request, res: Response) => {
    const tokens = await this.authService.refresh(req.body.refreshToken);
    res.json({ success: true, data: tokens });
  };

  logout = async (req: Request, res: Response) => {
    await this.authService.logout(req.body.refreshToken);
    res.json({ success: true, message: 'Logged out' });
  };

  me = async (req: Request, res: Response) => {
    const user = await this.authService.getMe(req.user!.id); // req.user was set by the authenticate middleware
    res.json({ success: true, data: user });
  };
}
