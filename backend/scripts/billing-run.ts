import 'dotenv/config';
import { connectDatabase, disconnectDatabase } from '../src/config/database';
import { runBillingCycle } from '../src/modules/billing/billing-run-service';

async function main() {
  await connectDatabase();
  const summary = await runBillingCycle();
  console.log(JSON.stringify(summary, null, 2));
}

main()
  .catch((error) => {
    console.error('Billing run failed', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase();
  });
