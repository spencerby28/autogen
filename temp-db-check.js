import { db } from './src/lib/server/db/index.js';
import { templateProjects } from './src/lib/server/db/schema.js';
import { desc } from 'drizzle-orm';

(async () => {
  try {
    console.log('Checking template projects...');
    const result = await db.select().from(templateProjects).orderBy(desc(templateProjects.id)).limit(5);
    console.log('Recent template projects:');
    console.log(JSON.stringify(result, null, 2));

    const count = await db.$count(templateProjects);
    console.log('Total template projects:', count);

    // Check the sequence
    const sequenceResult = await db.execute("SELECT last_value FROM template_projects_id_seq");
    console.log('Current sequence value:', sequenceResult[0]?.last_value);

  } catch (error) {
    console.error('Error:', error);
  } finally {
    process.exit(0);
  }
})();
