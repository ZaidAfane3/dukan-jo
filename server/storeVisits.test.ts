/* Who counts as a visitor (storeVisits.ts isBot): people in every browser and app shoppers use are counted; crawlers and
   link previews, of the same companies too, are not. A browser wrongly left out goes in this list. */
import { describe, expect, it, vi } from "vitest";

vi.mock("./db", () => ({ db: async () => { throw new Error("no database here"); } }));
import { isBot } from "./storeVisits";

const IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const droid = (model: string, more = "") => `Mozilla/5.0 (Linux; Android 10; ${model}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36${more}`;
const view = (model: string, more = "") => `Mozilla/5.0 (Linux; Android 13; ${model}; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36${more}`;

const PEOPLE: Record<string, string> = {
  "Safari, iPhone": `${IOS} Version/17.4 Mobile/15E148 Safari/604.1`,
  "Chrome, Android": droid("K"),
  "Chrome, Windows": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  "Firefox, Android": "Mozilla/5.0 (Android 13; Mobile; rv:121.0) Gecko/121.0 Firefox/121.0",
  "Instagram, iPhone": `${IOS} Mobile/15E148 Instagram 312.0.0.0 (iPhone14,5; iOS 17_4; ar_JO; ar; scale=3.00; 1170x2532; 548339486)`,
  "Instagram, Android": view("SM-A536E", " Instagram 312.0.0.0 Android (33/13; 450dpi; 1080x2177; samsung; SM-A536E; a53x; s5e8825; ar_JO; 548323754)"),
  "Facebook, iPhone": `${IOS} Mobile/15E148 [FBAN/FBIOS;FBAV/445.0.0.0;FBBV/547;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/17.4;FBSS/3;FBID/phone;FBLC/ar_AR;FBOP/5]`,
  "Facebook, Android": view("SM-A146P", " [FB_IAB/FB4A;FBAV/445.0.0.0;]"),
  "Messenger, Android": view("SM-A146P", " [FB_IAB/Orca-Android;FBAV/437.0.0.0;]"),
  "TikTok, iPhone": `${IOS} Mobile/15E148 musical_ly_32.5.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/ar Region/JO BytedanceWebview/d8a21c6`,
  "TikTok, Android": view("22101316G", " trill_320503 JsSdk/1.0 NetType/4G Channel/googleplay AppName/musical_ly app_version/32.5.3 ByteLocale/ar Region/JO BytedanceWebview/d8a21c6"),
  "Snapchat, iPhone": `${IOS} Version/17.4 Mobile/15E148 Safari/604.1 Snapchat/12.70.0.40 (like Safari/8617.2.4, panda)`,
  "Snapchat, Android": view("SM-S911B", " Snapchat/12.70.0.40 (SM-S911B; Android 13#33; gzip; )"),
  "Pinterest, iPhone": `${IOS} Mobile/15E148 [Pinterest/iOS]`,
  "Pinterest, Android": view("SM-G991B", " [Pinterest/Android]"),
  "LinkedIn, iPhone": `${IOS} Mobile/15E148 [LinkedInApp]/9.29.0`,
  "X, iPhone": `${IOS} Mobile/15E148 Twitter for iPhone/10.24`,
  "X, Android": view("Pixel 7", " TwitterAndroid"),
  "WhatsApp, named after the browser": view("SM-A546E", " WhatsApp/2.24.1.5"),
  "Telegram, Android": view("SM-A546E", " Telegram-Android/10.5.0 (Samsung SM-A546E; Android 13; SDK 33; HIGH)"),
  "Google app, iPhone": `${IOS} GSA/300.0.598994205 Mobile/15E148 Safari/604.1`,
  "Google app, Android": view("SM-A546E", " GSA/14.50.23.28.arm64"),
  "Samsung browser": "Mozilla/5.0 (Linux; Android 13; SAMSUNG SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/23.0 Chrome/115.0.0.0 Mobile Safari/537.36",
  "Huawei browser": "Mozilla/5.0 (Linux; Android 10; HarmonyOS; YAL-L21; HMSCore 6.12.0.302) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/99.0.4844.88 HuaweiBrowser/14.0.0.301 Mobile Safari/537.36",
  "Xiaomi browser": view("Redmi Note 12", " XiaoMi/MiuiBrowser/14.5.0-gn"),
  "Opera Mini": "Opera/9.80 (Android; Opera Mini/68.0.2254/191.303; U; ar) Presto/2.12.423 Version/12.16",
  "an old Android": "Mozilla/5.0 (Linux; U; Android 4.0.4; ar-ae; GT-I9100 Build/IMM76D) AppleWebKit/534.30 (KHTML, like Gecko) Version/4.0 Mobile Safari/534.30",
  "a CUBOT phone": droid("CUBOT X30"),
  "a CUBOT phone, written together": droid("CUBOT_NOTE_20 Build/QP1A.190711.020"),
  "a TECNO Phantom phone": droid("TECNO PHANTOM6-Plus Build/MRA58K"),
  "the Phantom wallet": `${IOS} Mobile/15E148 Phantom/ios/24.1.0`,
};

const PROGRAMS: Record<string, string> = {
  "Google": "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  "Bing preview": "Mozilla/5.0 (Windows NT 6.1; WOW64) AppleWebKit/534+ (KHTML, like Gecko) BingPreview/1.0b",
  "Facebook preview": "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
  "Facebook catalogue": "facebookcatalog/1.0",
  "Meta crawler": "meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)",
  "Meta fetcher": "meta-externalfetcher/1.1",
  "WhatsApp preview, Android": "WhatsApp/2.23.20.0 A",
  "WhatsApp preview, iPhone": "WhatsApp/2.23.20.0 i",
  "Telegram preview": "TelegramBot (like TwitterBot)",
  "X preview": "Twitterbot/1.0 (a link's card)",
  "LinkedIn preview": "LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)",
  "Snapchat preview": "Snap URL Preview Service; bot; snapchat; https://developers.snap.com/robots",
  "Pinterest crawler": "Mozilla/5.0 (compatible; Pinterestbot/1.0; +http://www.pinterest.com/bot.html)",
  "Pinterest's old crawler": "Pinterest/0.2 (+http://www.pinterest.com/)",
  "TikTok's crawler": "Mozilla/5.0 (Linux; Android 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; Bytespider; spider-feedback@bytedance.com)",
  "Apple": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15 (Applebot/0.1; +http://www.apple.com/go/applebot)",
  "PhantomJS": "Mozilla/5.0 (Unknown; Linux x86_64) AppleWebKit/538.1 (KHTML, like Gecko) PhantomJS/2.1.1 Safari/538.1",
  "headless Chrome": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/120.0.0.0 Safari/537.36",
  "a script": "python-requests/2.31.0",
  "nothing": "",
};

describe("who counts as a visitor", () => {
  it.each(Object.entries(PEOPLE))("counted: %s", (_, ua) => expect(isBot(ua)).toBe(false));
  it.each(Object.entries(PROGRAMS))("not counted: %s", (_, ua) => expect(isBot(ua)).toBe(true));
});
