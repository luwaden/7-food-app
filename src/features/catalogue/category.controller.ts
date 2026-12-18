import type { Request, Response } from 'express';
import type { CategoryService } from './category.service';

export class CategoryController {
  constructor(private categoryService: CategoryService) {}

  list = async (_req: Request, res: Response) => {
    res.json({ success: true, data: await this.categoryService.list() });
  };

  create = async (req: Request, res: Response) => {
    const category = await this.categoryService.create(req.body.name);
    res.status(201).json({ success: true, data: category });
  };

  remove = async (req: Request, res: Response) => {
    await this.categoryService.remove(String(req.params.id));
    res.json({ success: true, message: 'Category removed' });
  };
}
