import React, { createContext, useContext, useState, useEffect } from 'react';
import { Platform } from 'react-native';
import PostHog from 'posthog-react-native';

const PostHogContext = createContext<PostHog | null>(null);

export const PostHogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [posthog, setPosthog] = useState<PostHog | null>(null);

  useEffect(() => {
    // Only initialize PostHog on client side (not during SSR)
    if (typeof window !== 'undefined' || Platform.OS !== 'web') {
      try {
        const posthogInstance = new PostHog(
          'phc_PsvYNX5tSzNi11tEPb5CDEpHUIudy3P3y6js1X9d750',
          {
            host: 'https://app.posthog.com',
            captureApplicationLifecycleEvents: true,
            captureDeepLinks: true,
            enableSessionReplay: false,
          }
        );
        setPosthog(posthogInstance);
      } catch (error) {
        console.warn('PostHog initialization failed:', error);
      }
    }
  }, []);

  return (
    <PostHogContext.Provider value={posthog}>
      {children}
    </PostHogContext.Provider>
  );
};

export const usePostHog = () => {
  const context = useContext(PostHogContext);
  if (!context) {
    // Return a mock object if PostHog is not initialized
    // This prevents errors if PostHog fails to load
    return {
      capture: () => {},
      identify: () => {},
      reset: () => {},
    } as any;
  }
  return context;
};
