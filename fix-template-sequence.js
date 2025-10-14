import postgres from 'postgres';

// Use process.env directly for Node.js context
if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL environment variable is not set');
}

const client = postgres(process.env.DATABASE_URL);

async function fixTemplateProjectsSequence() {
  try {
    console.log('Fixing template_projects sequence...');

    // Get the current maximum ID from the table
    const maxIdResult = await client`SELECT COALESCE(MAX(id), 0) as max_id FROM template_projects`;
    const maxId = maxIdResult[0].max_id;
    console.log(`Current maximum ID in template_projects table: ${maxId}`);

    // Get the current sequence value
    const sequenceResult = await client`SELECT last_value FROM template_projects_id_seq`;
    const currentSequenceValue = sequenceResult[0].last_value;
    console.log(`Current sequence value: ${currentSequenceValue}`);

    // Reset the sequence to start from max_id + 1
    const newSequenceStart = maxId + 1;
    await client`ALTER SEQUENCE template_projects_id_seq RESTART WITH ${newSequenceStart}`;
    console.log(`Reset sequence to start from: ${newSequenceStart}`);

    // Verify the fix
    const verifyResult = await client`SELECT last_value FROM template_projects_id_seq`;
    const newSequenceValue = verifyResult[0].last_value;
    console.log(`Verified new sequence value: ${newSequenceValue}`);

    console.log('✅ Sequence fix completed successfully!');
  } catch (error) {
    console.error('❌ Error fixing sequence:', error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

// Run the fix
fixTemplateProjectsSequence();
