import fs from 'fs';
import path from 'path';

function walk(dir) {
  const files = fs.readdirSync(dir);
  files.forEach(file => {
    const fullPath = path.join(dir, file);
    if (fs.statSync(fullPath).isDirectory()) {
      walk(fullPath);
    } else {
      let newName = file;
      newName = newName.replace(/feed/g, 'pulse');
      newName = newName.replace(/local-pulse/g, 'locality');
      newName = newName.replace(/communities/g, 'tribes');
      newName = newName.replace(/community/g, 'tribe');
      
      if (newName !== file) {
        const newFullPath = path.join(dir, newName);
        fs.renameSync(fullPath, newFullPath);
        console.log(`Renamed: ${fullPath} -> ${newFullPath}`);
      }
    }
  });
}

walk('./src');
walk('./functions/src');
walk('./dataconnect');
