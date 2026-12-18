import type { Request, Response } from 'express';
import type { PaymentService } from './payment.service';

export class PaymentController {
  constructor(private paymentService: PaymentService) {}

  start = async (req: Request, res: Response) => {
    const payment = await this.paymentService.start(req.user!.id, req.body.orderId);
    res.status(201).json({ success: true, data: payment });
  };

  verify = async (req: Request, res: Response) => {
    const payment = await this.paymentService.verifyForCustomer(req.user!.id, String(req.params.reference));
    res.json({ success: true, data: payment });
  };

  list = async (req: Request, res: Response) => {
    const payments = await this.paymentService.list(req.user!, req.query.status as string | undefined);
    res.json({ success: true, data: payments });
  };

  // Called by the gateway, not by a person. The gateway only needs a quick "200 OK".
  webhook = async (req: Request, res: Response) => {
    await this.paymentService.handleWebhook(req.rawBody ?? Buffer.alloc(0), req.header('x-paystack-signature'));
    res.sendStatus(200);
  };

  refund = async (req: Request, res: Response) => {
    const payment = await this.paymentService.refund(String(req.params.id));
    res.json({ success: true, data: payment });
  };

  simulate = async (req: Request, res: Response) => {
    const payment = await this.paymentService.simulate(req.user!.id, req.body.reference, req.body.outcome);
    res.json({ success: true, data: payment });
  };
}
