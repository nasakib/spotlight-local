import React from 'react';
import Link from 'next/link';

interface RichTextParserProps {
  text: string;
}

export function RichTextParser({ text }: RichTextParserProps) {
  if (!text) return null;

  // Tokenize by Bold, Italics, Links, and Hashtags
  // Match priority is established by OR order: Bold (** or __), Link ([]()), Italic (* or _), Hashtag (#tag)
  const tokenRegex = /(\*\*.*?\*\*|__.*?__|\[.*?\]\(.*?\)|\*.*?\*|_.*?_|#[\w]+)/g;
  
  const parts = text.split(tokenRegex);

  return (
    <>
      {parts.map((part, i) => {
        if (!part) return null;

        // 1. Check if part is a Link: [text](url)
        const linkMatch = part.match(/^\[(.*?)\]\((.*?)\)$/);
        if (linkMatch) {
           const [, linkText, linkUrl] = linkMatch;
           // Strictly sanitize URL: only allow http, https, mailto
           const isSafeUrl = /^(https?|mailto):/i.test(linkUrl);
           
           if (isSafeUrl) {
              return (
                <a key={i} href={linkUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-bold" onClick={e => e.stopPropagation()}>
                  <RichTextParser text={linkText} />
                </a>
              );
           }
           // If unsafe, neutralize and render as text
           return <React.Fragment key={i}>{part}</React.Fragment>;
        }

        // 2. Check if part is Bold
        if ((part.startsWith('**') && part.endsWith('**')) || (part.startsWith('__') && part.endsWith('__'))) {
           if (part.length > 4) {
               return (
                 <strong key={i} className="font-black text-foreground">
                   <RichTextParser text={part.slice(2, -2)} />
                 </strong>
               );
           }
        }

        // 3. Check if part is Italic
        if ((part.startsWith('*') && part.endsWith('*')) || (part.startsWith('_') && part.endsWith('_'))) {
           if (part.length > 2) {
               return (
                 <em key={i} className="italic font-medium">
                   <RichTextParser text={part.slice(1, -1)} />
                 </em>
               );
           }
        }

        // 4. Check if part is Hashtag
        if (part.startsWith('#') && part.length > 1) {
          const tag = part.substring(1);
          return (
            <Link
              key={i}
              href={`/search?q=${encodeURIComponent(tag)}`}
              className="text-primary hover:underline hover:text-primary/80 font-bold"
              onClick={(e) => e.stopPropagation()}
            >
              {part}
            </Link>
          );
        }

        // Plain text
        return <React.Fragment key={i}>{part}</React.Fragment>;
      })}
    </>
  );
}

