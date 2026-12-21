// Inactive Adsterra inventory. Keep provider identifiers out of the rendering path.
export const BANNERS = {
  "728x90": "b51326030935f3badee5ff4632dee688",
  "468x60": "bcbd6fcf2c7f237cf0f2ba6a84b21bbd",
  "320x50": "a74b2b94c42cfdd310a701a589c361ae",
  "300x250": "dfd904ee9175a230c2eef5c29fb5e268",
  "160x600": "20a98bae794885cfa7ddd2053917366e",
  "160x300": "48518715a1547fa099fd14928e32a1a1",
} as const;
export type BannerSize = keyof typeof BANNERS;

export const AD_HOST = "https://bancadeltempoidea.org";
export const DIRECT_LINK = "https://directyp.org/4/b4eefb67616bec6bc9adcfe7b747c799";
export const NATIVE_KEY = "f61865e67caf11f95efecdc6ffc74c6f";

export const POPUNDER = "https://aarems.org/1/88f4ba046f7872373de79b769d84871e";
export const SOCIAL_BAR = `${AD_HOST}/14/5d802a99dacca7d47c0847f56cc5379c`;
export const NATIVE = `${AD_HOST}/21/${NATIVE_KEY}`;

export function srcDoc(size: BannerSize) {
  const [w, h] = size.split("x").map(Number);
  const key = BANNERS[size];
  return `<!doctype html><html><head><style>html,body{margin:0;padding:0;overflow:hidden;background:transparent}</style></head><body>
<script>atOptions={key:'${key}',format:'iframe',height:${h},width:${w},params:{}};</script>
<script data-cfasync="false" src="${AD_HOST}/22/${key}"></script></body></html>`;
}
