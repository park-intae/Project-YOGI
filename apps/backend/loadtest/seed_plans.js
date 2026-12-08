const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const CARRIERS = ['우체국', '프리티', '아이즈모바일', '스마텔', '유니컴즈', '큰사람', '에스원안심모바일'];
const BASE_NETWORKS = ['SKT망', 'KT망', 'LGU+망'];
const NETWORK_TYPES = ['LTE', '5G'];
const DATA_OPTIONS = [1, 3, 5, 7, 10, 15, 30, 50, 100, -1];
const VOICE_OPTIONS = [100, 200, 300, 500, 1000, -1];

async function main() {
  const count = 100;
  for (let i = 1; i <= count; i++) {
    const carrier = CARRIERS[i % CARRIERS.length];
    const baseNetwork = BASE_NETWORKS[i % BASE_NETWORKS.length];
    const networkType = NETWORK_TYPES[i % NETWORK_TYPES.length];
    const dataAllowanceGb = DATA_OPTIONS[i % DATA_OPTIONS.length];
    const voiceAllowanceMin = VOICE_OPTIONS[i % VOICE_OPTIONS.length];
    const baseFee = 4500 + (i % 20) * 2000;
    const planName = `${carrier} ${networkType} 실속요금제 #${i}`;

    await prisma.plan.upsert({
      where: {
        carrier_planName: {
          carrier,
          planName,
        },
      },
      update: {
        baseNetwork,
        networkType,
        baseFee,
        dataAllowanceGb,
        voiceAllowanceMin,
      },
      create: {
        carrier,
        baseNetwork,
        planName,
        networkType,
        baseFee,
        dataAllowanceGb,
        voiceAllowanceMin,
        rawPlanDescription: JSON.stringify({ seed: true, index: i }),
        planUrl: `https://www.epost.go.kr/comm/alddle/alddlePlanDetail.do?id=${i}`,
      },
    });
  }

  const total = await prisma.plan.count();
  console.log(`Seeded plans successfully. Total plans in DB: ${total}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
