import { Client } from '@notionhq/client';

const notion = new Client({ auth: process.env.NOTION_TOKEN });
const DATABASE_ID = process.env.NOTION_RELEASE_DB_ID!;

export async function createReleaseNote(version: string, artifactLink: string) {
  try {
    await notion.pages.create({
      parent: { database_id: DATABASE_ID },
      properties: {
        Version: { title: [{ text: { content: version } }] },
        Artifact: { url: artifactLink },
        Date: { date: { start: new Date().toISOString() } }
      }
    });
    console.log(`Release note created successfully for ${version}`);
  } catch (error) {
    console.error('Failed to create Notion release note:', error);
    process.exit(1);
  }
}

// To allow running directly from CLI: npm run ts-node scripts/update-notion.ts <version> <link>
if (require.main === module) {
  const [,, version, link] = process.argv;
  if (!version || !link) {
    console.error('Usage: update-notion.ts <version> <artifactLink>');
    process.exit(1);
  }
  createReleaseNote(version, link);
}
