import type { Request, Response } from 'express';
import { app } from '../server';
import { initDatabase } from '../server/db';

export default async function handler(req: Request, res: Response) {
  await initDatabase();
  return app(req, res);
}
