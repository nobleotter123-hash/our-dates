import webpush from "npm:web-push@3.6.7";
export const SUBJECT = "https://nobleotter123-hash.github.io/our-dates/";
export type Keys = { publicKey: string; privateKey: string };
export type Sub = { id: string; endpoint: string; p256dh: string; auth: string };
export const makeKeys = (): Keys => webpush.generateVAPIDKeys();
export function request(sub: Sub, payload: unknown, keys: Keys) {
  return webpush.generateRequestDetails(
    { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
    JSON.stringify(payload),
    { vapidDetails: { subject: SUBJECT, ...keys }, TTL: 86400, urgency: "high" },
  );
}
