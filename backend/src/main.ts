
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Trust forwarding headers only when the TCP peer is a local reverse proxy.
  // Direct clients cannot spoof X-Forwarded-For from a non-loopback address.
  app.getHttpAdapter().getInstance().set('trust proxy', 'loopback');

  app.setGlobalPrefix('api');

  app.enableCors();

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  await app.listen(3100, '0.0.0.0');
}

bootstrap();
