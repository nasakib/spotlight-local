import { sanitizeHtml } from '@/lib/sanitization';

export default function TestPurifyPage() {
  const dirty = '<p>This is a test</p><script>alert("XSS")</script>';
  const clean = sanitizeHtml(dirty);

  return (
    <div>
      <h1>Test Purify Page</h1>
      <div dangerouslySetInnerHTML={{ __html: clean }} />
    </div>
  );
}
