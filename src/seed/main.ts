import { PrismaService } from '../prisma/prisma.service';
import { runSeed } from './seed';

async function main(): Promise<void> {
  const prisma = new PrismaService();
  try {
    await runSeed(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
