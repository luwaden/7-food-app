import type { Request, Response } from 'express';
import type { CartService } from './cart.service';

export class CartController {
  constructor(private cartService: CartService) {}

  get = async (req: Request, res: Response) => {
    res.json({ success: true, data: await this.cartService.getCart(req.user!.id) });
  };

  addItem = async (req: Request, res: Response) => {
    const cart = await this.cartService.addItem(req.user!.id, req.body.productId, req.body.quantity);
    res.json({ success: true, data: cart });
  };

  changeQuantity = async (req: Request, res: Response) => {
    const cart = await this.cartService.changeQuantity(req.user!.id, String(req.params.productId), req.body.quantity);
    res.json({ success: true, data: cart });
  };

  removeItem = async (req: Request, res: Response) => {
    const cart = await this.cartService.removeItem(req.user!.id, String(req.params.productId));
    res.json({ success: true, data: cart });
  };

  clear = async (req: Request, res: Response) => {
    await this.cartService.clear(req.user!.id);
    res.json({ success: true, message: 'Cart emptied' });
  };
}
