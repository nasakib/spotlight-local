import { type LucideProps, Loader2 } from "lucide-react";

export const Icons = {
  spinner: (props: LucideProps) => (
    <Loader2 className="h-4 w-4 animate-spin" {...props} />
  ),
  google: (props: LucideProps) => (
    <svg role="img" viewBox="0 0 48 48" className="h-5 w-5" {...props}>
      <title>Google G Logo</title>
      <path
        fill="#4285F4"
        d="M45.12 24.5c0-1.56-.14-3.06-.4-4.5H24v8.51h11.84c-.51 2.75-2.06 5.08-4.39 6.64v5.52h7.11c4.16-3.83 6.56-9.47 6.56-16.17z"
      />
      <path
        fill="#34A853"
        d="M24 46c5.94 0 10.92-1.96 14.56-5.3l-7.11-5.52c-1.96 1.32-4.49 2.1-7.45 2.1-5.73 0-10.58-3.87-12.31-9.07H4.34v5.7C7.96 40.5 15.4 46 24 46z"
      />
      <path
        fill="#FBBC05"
        d="M11.69 28.18c-.38-.91-.59-1.9-.59-2.93s.21-2.02.59-2.93v-5.7H4.34C2.85 19.49 2 21.68 2 24.25s.85 4.76 2.34 6.63l7.35-5.7z"
      />
      <path
        fill="#EA4335"
        d="M24 9.75c3.23 0 6.13 1.11 8.41 3.29l6.31-6.31C34.91 2.85 29.94 1 24 1 15.4 1 7.96 5.5 4.34 11.63l7.35 5.7c1.73-5.2 6.58-9.08 12.31-9.08z"
      />
    </svg>
  ),
};

