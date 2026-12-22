/**
 * The rest-over push. Push messages pass through Apple's/Google's servers and show on the lock screen, so the text is
 * fixed: no exercise names, weights, sets or other workout details. One tag, so a new alert replaces the last one.
 */
export const REST_ALERT_TAG = "rest-over";

export interface RestAlertMessage {
  title: string;
  body: string;
  url: string;
  tag: string;
  /** Buzz again even though an older alert with the same tag is still showing. */
  renotify: true;
  /** The service worker skips the banner when the app is open and focused (it beeps in the app instead). */
  onlyWhenAway: true;
}

export const REST_ALERT_MESSAGE: RestAlertMessage = {
  title: "Rest is over",
  body: "Time for your next set.",
  url: "/workout",
  tag: REST_ALERT_TAG,
  renotify: true,
  onlyWhenAway: true,
};
