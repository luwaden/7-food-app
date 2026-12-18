import { Router } from 'express';
import { authenticate, authorize } from '../auth/auth.middleware';
import { validate } from '../../shared/validate';
import { CategoryController } from './category.controller';
import { CategoryRepository } from './category.repository';
import { createCategorySchema } from './category.schemas';
import { CategoryService } from './category.service';
import { ProductRepository } from './product.repository';

// This feature plugs itself together.
const categoryService = new CategoryService(new CategoryRepository(), new ProductRepository());
const categoryController = new CategoryController(categoryService);

export const categoryRoutes = Router();

categoryRoutes.get('/', categoryController.list); // anyone can look
categoryRoutes.post('/', authenticate, authorize('admin'), validate(createCategorySchema), categoryController.create);
categoryRoutes.delete('/:id', authenticate, authorize('admin'), categoryController.remove);
