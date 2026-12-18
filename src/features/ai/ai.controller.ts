import type { Request, Response } from 'express';
import { AppError } from '../../shared/AppError';
import type { AiService } from './ai.service';

export class AiController {
  constructor(private aiService: AiService) {}

  describe = async (req: Request, res: Response) => {
    const copy = await this.aiService.describeProduct(req.body.name, req.body.ingredients);
    res.json({ success: true, data: copy });
  };

  listingFromPhoto = async (req: Request, res: Response) => {
    if (!req.file) throw new AppError('Send a photo in the "image" field', 400);
    const draft = await this.aiService.listingFromPhoto(req.file);
    res.json({ success: true, data: draft });
  };

  assistant = async (req: Request, res: Response) => {
    const answer = await this.aiService.shoppingAssistant(req.body.message);
    res.json({ success: true, data: answer });
  };
}
