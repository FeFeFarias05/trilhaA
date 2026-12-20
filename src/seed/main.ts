import { PrismaService } from '../prisma/prisma.service';
import { executarSeed } from './seed';

async function main(): Promise<void> {
  const prisma = new PrismaService();
  try {
    await executarSeed(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((erro: unknown) => {
  console.error(erro);
  process.exit(1);
});
