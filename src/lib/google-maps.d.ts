
import '@googlemaps/google-maps-services-js';

declare module '@googlemaps/google-maps-services-js' {
  interface PlaceData {
    current_opening_hours?: {
      open_now: boolean;
      periods: {
        open: {
          day: number;
          time: string;
        };
        close: {
          day: number;
          time: string;
        };
      }[];
      weekday_text: string[];
    };
  }
}

