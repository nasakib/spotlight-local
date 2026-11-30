import fs from 'fs';
import path from 'path';

// Load environment variables from .env.local if present
const envLocalPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envLocalPath)) {
  const envContent = fs.readFileSync(envLocalPath, 'utf8');
  for (const line of envContent.split('\n')) {
    if (line.startsWith('#') || !line.trim()) continue;
    const [key, ...valueParts] = line.split('=');
    const value = valueParts.join('=').trim();
    process.env[key.trim()] = value;
  }
}

const NOTION_TOKEN = process.env.NOTION_API_TOKEN;
const PAGE_ID = process.env.NOTION_PAGE_ID;

if (!NOTION_TOKEN || !PAGE_ID) {
  console.error('\x1b[31mError: Please configure NOTION_API_TOKEN and NOTION_PAGE_ID in your .env.local file.\x1b[0m');
  process.exit(1);
}

const OUTLINE_FILE = path.resolve(process.cwd(), 'scratch/notion_outline.md');

// Helper: Make requests to the Notion API
async function notionRequest(endpoint, method = 'GET', body = null) {
  const headers = {
    'Authorization': `Bearer ${NOTION_TOKEN}`,
    'Notion-Version': '2022-06-28',
    'Content-Type': 'application/json',
  };

  const options = { method, headers };
  if (body) {
    options.body = JSON.stringify(body);
  }

  const res = await fetch(`https://api.notion.com/v1${endpoint}`, options);
  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Notion API Error (${res.status}): ${errorText}`);
  }
  return res.json();
}

// Convert Notion Blocks to Markdown
function parseBlocksToMarkdown(blocks) {
  let markdown = '';
  for (const block of blocks) {
    const type = block.type;
    const richText = block[type]?.rich_text || [];
    const text = richText.map(t => t.plain_text).join('');

    switch (type) {
      case 'heading_1':
        markdown += `# ${text}\n\n`;
        break;
      case 'heading_2':
        markdown += `## ${text}\n\n`;
        break;
      case 'heading_3':
        markdown += `### ${text}\n\n`;
        break;
      case 'bulleted_list_item':
        markdown += `- ${text}\n`;
        break;
      case 'numbered_list_item':
        markdown += `1. ${text}\n`;
        break;
      case 'to_do':
        const checked = block.to_do.checked;
        markdown += `- [${checked ? 'x' : ' '}] ${text}\n`;
        break;
      case 'paragraph':
        markdown += `${text}\n\n`;
        break;
      default:
        // Ignore unsupported blocks gracefully
        break;
    }
  }
  return markdown.trim() + '\n';
}

// Convert Markdown lines into Notion Block objects
function parseLineToBlock(line) {
  let text = line.trim();

  if (text.startsWith('# ')) {
    return {
      object: 'block',
      type: 'heading_1',
      heading_1: { rich_text: [{ text: { content: text.substring(2) } }] }
    };
  }
  if (text.startsWith('## ')) {
    return {
      object: 'block',
      type: 'heading_2',
      heading_2: { rich_text: [{ text: { content: text.substring(3) } }] }
    };
  }
  if (text.startsWith('### ')) {
    return {
      object: 'block',
      type: 'heading_3',
      heading_3: { rich_text: [{ text: { content: text.substring(4) } }] }
    };
  }
  if (text.startsWith('- [ ] ')) {
    return {
      object: 'block',
      type: 'to_do',
      to_do: {
        rich_text: [{ text: { content: text.substring(6) } }],
        checked: false
      }
    };
  }
  if (text.startsWith('- [x] ') || text.startsWith('- [X] ')) {
    return {
      object: 'block',
      type: 'to_do',
      to_do: {
        rich_text: [{ text: { content: text.substring(6) } }],
        checked: true
      }
    };
  }
  if (text.startsWith('- ') || text.startsWith('* ')) {
    return {
      object: 'block',
      type: 'bulleted_list_item',
      bulleted_list_item: { rich_text: [{ text: { content: text.substring(2) } }] }
    };
  }
  const numberedMatch = text.match(/^\d+\.\s(.*)/);
  if (numberedMatch) {
    return {
      object: 'block',
      type: 'numbered_list_item',
      numbered_list_item: { rich_text: [{ text: { content: numberedMatch[1] } }] }
    };
  }

  // Regular paragraph
  return {
    object: 'block',
    type: 'paragraph',
    paragraph: { rich_text: [{ text: { content: line } }] }
  };
}

// Pull blocks from Notion and write to scratch/notion_outline.md
async function pullOutline() {
  console.log(`Fetching blocks for page: ${PAGE_ID}...`);
  const data = await notionRequest(`/blocks/${PAGE_ID}/children`);
  const markdown = parseBlocksToMarkdown(data.results);

  // Ensure scratch directory exists
  const scratchDir = path.dirname(OUTLINE_FILE);
  if (!fs.existsSync(scratchDir)) {
    fs.mkdirSync(scratchDir, { recursive: true });
  }

  fs.writeFileSync(OUTLINE_FILE, markdown, 'utf8');
  console.log(`\x1b[32mSuccess! Outline successfully pulled to ${OUTLINE_FILE}\x1b[0m`);
}

// Push local changes back to the Notion page by clearing and appending blocks
async function pushOutline() {
  if (!fs.existsSync(OUTLINE_FILE)) {
    console.error(`\x1b[31mError: No local outline file found at ${OUTLINE_FILE}. Run pull first.\x1b[0m`);
    process.exit(1);
  }

  console.log('Reading local outline file...');
  const markdown = fs.readFileSync(OUTLINE_FILE, 'utf8');
  const lines = markdown.split('\n').filter(line => line.trim() !== '');

  // Parse lines into Notion blocks
  const newBlocks = lines.map(parseLineToBlock);

  // Fetch current page blocks to delete them first (to execute an absolute overwrite sync)
  console.log('Retrieving existing blocks on page...');
  const currentBlocks = await notionRequest(`/blocks/${PAGE_ID}/children`);

  console.log(`Deleting ${currentBlocks.results.length} old blocks...`);
  for (const block of currentBlocks.results) {
    await notionRequest(`/blocks/${block.id}`, 'DELETE');
  }

  console.log(`Appending ${newBlocks.length} new blocks...`);
  // Notion API has a limit of 100 blocks per children append request. We chunk them into groups of 50.
  const chunkSize = 50;
  for (let i = 0; i < newBlocks.length; i += chunkSize) {
    const chunk = newBlocks.slice(i, i + chunkSize);
    await notionRequest(`/blocks/${PAGE_ID}/children`, 'PATCH', { children: chunk });
  }

  console.log('\x1b[32mSuccess! Live Notion page successfully synchronized with local changes.\x1b[0m');
}

// Main CLI logic
const command = process.argv[2];
if (command === 'pull') {
  pullOutline().catch(err => {
    console.error('\x1b[31mFailed to pull outline:\x1b[0m', err.message);
    process.exit(1);
  });
} else if (command === 'push') {
  pushOutline().catch(err => {
    console.error('\x1b[31mFailed to push outline:\x1b[0m', err.message);
    process.exit(1);
  });
} else {
  console.log('Notion Sync Tool');
  console.log('Usage:');
  console.log('  node scripts/sync-notion.mjs pull  - Pull live Notion page to local markdown file');
  console.log('  node scripts/sync-notion.mjs push  - Overwrite live Notion page with local markdown changes');
}
