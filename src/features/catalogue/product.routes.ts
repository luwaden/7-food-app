import { Router } from 'express';
import { authenticate, authorize } from '../auth/auth.middleware';
import { validate } from '../../shared/validate';
import { imageStorage } from '../uploads/imageStorage';
import { uploadImage } from '../uploads/upload.middleware';
import { CategoryRepository } from './category.repository';
import { ProductController } from './product.controller';
import { ProductRepository } from './product.repository';
import { createProductSchema, updateProductSchema } from './product.schemas';
import { ProductService } from './product.service';

// This feature plugs itself together.
const productService = new ProductService(new ProductRepository(), new CategoryRepository(), imageStorage);
const productController = new ProductController(productService);

export const productRoutes = Router();

// Anyone can look at products (no login needed).
productRoutes.get('/', productController.list);
productRoutes.get('/:id', productController.getOne);

// Sellers and admins can change products. Ownership is checked inside the service.
productRoutes.post('/', authenticate, authorize('seller', 'admin'), validate(createProductSchema), productController.create);
productRoutes.patch('/:id', authenticate, authorize('seller', 'admin'), validate(updateProductSchema), productController.update);
productRoutes.delete('/:id', authenticate, authorize('seller', 'admin'), productController.remove);

// Pictures. The ORDER matters: who are you (authenticate) -> may you (authorize) -> read the file (uploadImage) -> our code.
productRoutes.post('/:id/images', authenticate, authorize('seller', 'admin'), uploadImage, productController.addImage);
productRoutes.delete('/:id/images/:imageId', authenticate, authorize('seller', 'admin'), productController.removeImage);
