
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import Link from 'next/link';

export default function PrivacyPolicyPage() {
  // Use a static date or suppress hydration warning to avoid SSR mismatch
  const lastUpdated = "June 13, 2026";

  return (
    <div className="w-full max-w-3xl mx-auto px-4 py-4">
      <header className="text-center mb-10">
        <Link href="/" className="text-primary hover:underline mb-4 inline-block">
          &larr; Back to Spotlight Local
        </Link>
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-primary">
          Privacy Policy
        </h1>
        <p className="mt-3 text-lg text-muted-foreground">
          Last updated: {lastUpdated}
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Introduction</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-muted-foreground">
          <p>
            Welcome to Spotlight Local (&quot;we,&quot; &quot;our,&quot; or &quot;us&quot;). We are committed to protecting your privacy. This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you use our application, including our AI-powered features.
          </p>
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Information We Collect</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-muted-foreground">
          <p>We may collect information about you in a variety of ways. The information we may collect includes:</p>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong>Personal Data:</strong> When you register using Google, we collect personally identifiable information such as your name, email address, and profile picture that you voluntarily give to us.
            </li>
            <li>
              <strong>Location Data:</strong> We request access to your location data (either from your browser or from text input) to provide our core service: finding relevant spots and events near you.
            </li>
            <li>
              <strong>User-Generated Content:</strong> We collect the information you provide when using our features. This includes saved spots, reviews, personal notes, uploaded photos/videos, and the details of any plans you create (Daily, Group, or Conditional Planners). Your interactions with the AI Concierge and tribe pulse are also collected.
            </li>
            <li>
              <strong>AI Profile Data:</strong> To provide a personalized experience, our AI generates a profile for you based on your saved spots and interactions. This includes a summary of your inferred preferences and interests. You can view this AI-generated profile on your profile page.
            </li>
             <li>
              <strong>Derivative Data:</strong> Our servers automatically collect information like your IP address and browser type. This also includes data from your interactions with our AI features, which we use for analysis and service improvement.
            </li>
          </ul>
        </CardContent>
      </Card>
      
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>How We Use Your Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-muted-foreground">
           <p>Having accurate information about you permits us to provide you with a smooth, efficient, and customized experience. Specifically, we may use information collected about you to:</p>
           <ul className="list-disc space-y-2 pl-5">
            <li>Create and manage your account.</li>
            <li>Personalize your app experience, such as generating an &quot;AI Top Pick&quot; in search results.</li>
            <li>Power our AI features, including the Daily Planner, Group Planner, Conditional Planner, and AI Concierge.</li>
            <li>Generate and refine your personal AI profile to improve the relevance of recommendations, content, and advertisements.</li>
            <li>Enable user-to-user communications within features like public plans and the tribe pulse.</li>
            <li>Monitor and analyze usage and trends to improve your experience with the application.</li>
            <li>Notify you about your saved plans when conditions (like weather) are met.</li>
           </ul>
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Disclosure of Your Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-muted-foreground">
            <p>We may share information we have collected about you in certain situations. Your information may be disclosed as follows:</p>
            <ul className="list-disc space-y-2 pl-5">
                <li>
                    <strong>By Law or to Protect Rights:</strong> If we believe the release of information about you is necessary to respond to legal process, to investigate or remedy potential violations of our policies, or to protect the rights, property, and safety of others, we may share your information as permitted or required by any applicable law.
                </li>
                <li>
                    <strong>Third-Party Service Providers:</strong> We share information with third parties that perform services for us. This includes Google (for Google Maps, Firebase, and Gemini AI services) and OpenWeatherMap (for weather data).
                </li>
                 <li>
                    <strong>Tribe Features:</strong> When you post recommendations, create a public plan, or interact with the tribe pulse, other users of the application will be able to see your name, profile picture, and the content you have shared.
                </li>
                 <li>
                    <strong>Business Partners:</strong> We may share your AI-generated profile (which does not contain your name, email, or photo) with our business partners to offer you relevant promotions and advertisements.
                </li>
            </ul>
        </CardContent>
      </Card>

        <Card className="mt-6">
        <CardHeader>
          <CardTitle>Contact Us</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-muted-foreground">
            <p>If you have questions or comments about this Privacy Policy, please contact us at:</p>
            <p>
                Spotlight Local Support<br/>
                <a href="mailto:support@spotlight.info" className="text-primary hover:underline">support@spotlight.info</a>
            </p>
        </CardContent>
      </Card>

    </div>
  );
}

