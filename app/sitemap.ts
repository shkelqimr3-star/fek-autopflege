import type { MetadataRoute } from "next";
export default function sitemap(): MetadataRoute.Sitemap {return ["/","/booking","/impressum","/datenschutz"].map(path=>({url:"https://fek-autopflege.vercel.app"+path}));}
