/**
 * Vercel sunucu fonksiyonu: POST /api/fotograftan-nota
 * Ortam değişkenleri: ANTHROPIC_API_KEY (zorunlu), NOTA_ERISIM_KODU, NOTA_IZINLI_KAYNAKLAR, NOTA_IP_SINIRI, NOTA_GUNLUK_SINIR.
 */
import { handle, Limiter, type Env } from '../sunucu/fotograf';

const env = process.env as Env;
const limiter = new Limiter(Number(env.NOTA_IP_SINIRI ?? 6), Number(env.NOTA_GUNLUK_SINIR ?? 300));

export function POST(req: Request): Promise<Response> {
  return handle(req, { env, limiter });
}

export function OPTIONS(req: Request): Promise<Response> {
  return handle(req, { env, limiter });
}
