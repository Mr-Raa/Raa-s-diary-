import type { Request, Response } from 'express';
import { app } from '../server';
import { initDatabase } from '../server/db';

export default async function handler(req: Request, res: Response) {
  try {
    await initDatabase();
    return app(req, res);
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Serverless startup failed.',
    });
  }
}
