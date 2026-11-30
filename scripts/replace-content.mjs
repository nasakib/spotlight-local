import fs from 'fs';
import path from 'path';

function walk(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach(function(file) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat && stat.isDirectory()) { 
      /* Don't walk into node_modules, .git, .next */
      if (!['node_modules', '.git', '.next', '.firebase'].includes(file)) {
        results = results.concat(walk(fullPath));
      }
    } else { 
      if (
        fullPath.endsWith('.ts') || 
        fullPath.endsWith('.tsx') || 
        fullPath.endsWith('.js') || 
        fullPath.endsWith('.jsx') || 
        fullPath.endsWith('.md') ||
        fullPath.endsWith('.gql') ||
        fullPath.endsWith('.json') ||
        fullPath.endsWith('.yaml') ||
        fullPath.endsWith('.yml')
      ) {
        results.push(fullPath);
      }
    }
  });
  return results;
}

const files = walk('./src').concat(walk('./functions')).concat(walk('./dataconnect')).concat(walk('./docs'));

const replacements = [
  { from: /local-pulse/g, to: 'locality' },
  { from: /LocalPulse/g, to: 'Locality' },
  { from: /LOCAL_PULSE/g, to: 'LOCALITY' },
  
  { from: /feed/g, to: 'pulse' },
  { from: /Feed/g, to: 'Pulse' },
  { from: /FEED/g, to: 'PULSE' },
  
  { from: /communities/g, to: 'tribes' },
  { from: /Communities/g, to: 'Tribes' },
  { from: /COMMUNITIES/g, to: 'TRIBES' },
  
  { from: /community/g, to: 'tribe' },
  { from: /Community/g, to: 'Tribe' },
  { from: /COMMUNITY/g, to: 'TRIBE' }
];

let changedCount = 0;

files.forEach(file => {
  const original = fs.readFileSync(file, 'utf8');
  let content = original;
  
  replacements.forEach(({from, to}) => {
    content = content.replace(from, to);
  });
  
  if (content !== original) {
    fs.writeFileSync(file, content, 'utf8');
    changedCount++;
  }
});

console.log(`Updated content in ${changedCount} files.`);
