const csp = "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'"+(process.env.NODE_ENV==="development"?" 'unsafe-eval'":"")+"; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'";
const nextConfig={
 experimental:{serverComponentsExternalPackages:["pdfkit"]},
 async headers(){return [
 {source:"/:path*",headers:[{key:"Content-Security-Policy",value:csp},{key:"Strict-Transport-Security",value:"max-age=31536000; includeSubDomains"},{key:"X-Frame-Options",value:"DENY"},{key:"X-Content-Type-Options",value:"nosniff"},{key:"Referrer-Policy",value:"strict-origin-when-cross-origin"},{key:"Permissions-Policy",value:"camera=(), microphone=(), geolocation=()"}]},
 {source:"/admin",headers:[{key:"Content-Security-Policy",value:csp+"; frame-src https://sketchfab.com"}]},
 {source:"/fek-admin-sw.js",headers:[{key:"Cache-Control",value:"no-store"},{key:"Service-Worker-Allowed",value:"/admin"},{key:"X-Robots-Tag",value:"noindex"}]},
 {source:"/fek-admin.webmanifest",headers:[{key:"Content-Type",value:"application/manifest+json"},{key:"Cache-Control",value:"public, max-age=300"}]},
 ...["/admin","/login","/setup","/portal","/api/:path*"].map(source=>({source,headers:[{key:"X-Robots-Tag",value:"noindex, nofollow"},{key:"Cache-Control",value:"private, no-store"}]}))
 ];}
};
export default nextConfig;
