import type { Request, Response } from 'express';
import type { OrderService } from './order.service';

export class OrderController {
  constructor(private orderService: OrderService) {}

  checkout = async (req: Request, res: Response) => {
    const order = await this.orderService.checkout(req.user!.id, req.body);
    res.status(201).json({ success: true, data: order });
  };

  list = async (req: Request, res: Response) => {
    const orders = await this.orderService.list(req.user!, req.query.status as string | undefined);
    res.json({ success: true, data: orders });
  };

  getOne = async (req: Request, res: Response) => {
    const order = await this.orderService.getOrder(req.user!, String(req.params.id));
    res.json({ success: true, data: order });
  };

  cancel = async (req: Request, res: Response) => {
    const order = await this.orderService.cancel(req.user!, String(req.params.id));
    res.json({ success: true, data: order });
  };

  deliver = async (req: Request, res: Response) => {
    const order = await this.orderService.markDelivered(String(req.params.id));
    res.json({ success: true, data: order });
  };
}
