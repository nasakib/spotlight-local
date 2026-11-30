import fs from 'fs';
import path from 'path';

function walk(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach(function(file) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat && stat.isDirectory()) { 
      if (!['node_modules', '.git', '.next', '.firebase'].includes(file)) {
        results = results.concat(walk(fullPath));
      }
    } else { 
      if (fullPath.endsWith('.tsx') || fullPath.endsWith('.ts')) {
        results.push(fullPath);
      }
    }
  });
  return results;
}

const files = walk('./src');

const exactReplacements = [
  { from: /'Create Post'/g, to: "'Send Pulse'" },
  { from: />Create Post</g, to: ">Send Pulse<" },
  { from: /'Post Created'/g, to: "'Pulse sent.'" },
  { from: /'Your post is live!'/g, to: "'Pulse sent.'" },
  { from: /'Failed to create post'/g, to: "'Failed to send pulse'" },
  { from: />Post</g, to: ">Send Pulse<" },
  { from: />Post /g, to: ">Pulse " },
  { from: />Posts</g, to: ">Pulses<" },
  { from: /this post/g, to: "this pulse" },
  { from: /This post/g, to: "This pulse" },
  { from: /your post/g, to: "your pulse" },
  { from: /Your post/g, to: "Your pulse" },
  { from: /a post/g, to: "a pulse" },
  { from: /A post/g, to: "A pulse" },
  { from: /Replying to Post/g, to: "Replying to Pulse" },
  { from: /ready to be posted/g, to: "ready to be sent" },
  { from: /Map posts/g, to: "Map pulses" },
  { from: /map posts/g, to: "map pulses" },
  { from: /posting requires/g, to: "sending a pulse requires" },
  { from: /account to post/g, to: "account to send a pulse" },
  { from: /Account to Post/g, to: "Account to Send Pulse" },
];

let changedCount = 0;

files.forEach(file => {
  const original = fs.readFileSync(file, 'utf8');
  let content = original;
  
  exactReplacements.forEach(({from, to}) => {
    content = content.replace(from, to);
  });
  
  // Specific for CreatePost button
  content = content.replace(/>\s*Post\s*<\/button>/i, ">Send Pulse</button>");
  content = content.replace(/>\s*Post\s*<\/Button>/i, ">Send Pulse</Button>");
  
  if (content !== original) {
    fs.writeFileSync(file, content, 'utf8');
    changedCount++;
  }
});

console.log(`Updated content in ${changedCount} files.`);
