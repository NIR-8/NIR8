const APPS = {
  "medtime": { repository: "NIR-8/Medtime", workflow: "NIR-8/Medtime/.github/workflows/build.yml@refs/heads/main" },
  "call-pilot": { repository: "NIR-8/Call-pilot", workflow: "NIR-8/Call-pilot/.github/workflows/android.yml@refs/heads/main" },
  "roadwave": { repository: "NIR-8/Roadwave", workflow: "NIR-8/Roadwave/.github/workflows/signalfinder.yml@refs/heads/main" },
  "onevault": { repository: "NIR-8/OneVault", workflow: "NIR-8/OneVault/.github/workflows/android.yml@refs/heads/main" }
};
const AUDIENCE = "nir8-release-upload";
const ISSUER = "https://token.actions.githubusercontent.com";
let jwksCache = null;
let jwksExpiry = 0;
function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), { status, headers: {
    "content-type":"application/json; charset=utf-8","cache-control":"no-store",
    "x-content-type-options":"nosniff","access-control-allow-origin":"*",...extra
  }});
}
function b64urlBytes(value) {
  const padded=value.replace(/-/g,"+").replace(/_/g,"/")+"=".repeat((4-value.length%4)%4);
  const binary=atob(padded); return Uint8Array.from(binary,ch=>ch.charCodeAt(0));
}
function b64urlJson(value) { return JSON.parse(new TextDecoder().decode(b64urlBytes(value))); }
async function githubKeys() {
  if(jwksCache&&Date.now()<jwksExpiry)return jwksCache;
  const response=await fetch("https://token.actions.githubusercontent.com/.well-known/jwks",{headers:{accept:"application/json"}});
  if(!response.ok)throw new Error("GitHub signing keys unavailable");
  const data=await response.json(); jwksCache=data.keys||[]; jwksExpiry=Date.now()+600000; return jwksCache;
}
async function verifyGitHubToken(token,app) {
  const parts=token.split("."); if(parts.length!==3)throw new Error("Invalid upload token");
  const header=b64urlJson(parts[0]),claims=b64urlJson(parts[1]);
  if(header.alg!=="RS256"||!header.kid)throw new Error("Unsupported upload token");
  const jwk=(await githubKeys()).find(key=>key.kid===header.kid); if(!jwk)throw new Error("Unknown GitHub signing key");
  const publicKey=await crypto.subtle.importKey("jwk",jwk,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
  const valid=await crypto.subtle.verify("RSASSA-PKCS1-v1_5",publicKey,b64urlBytes(parts[2]),new TextEncoder().encode(parts[0]+"."+parts[1]));
  if(!valid)throw new Error("Invalid upload token signature");
  const now=Math.floor(Date.now()/1000),audienceOk=claims.aud===AUDIENCE||(Array.isArray(claims.aud)&&claims.aud.includes(AUDIENCE)),policy=APPS[app];
  if(!policy||!audienceOk||claims.iss!==ISSUER||!claims.exp||claims.exp<now||(claims.nbf&&claims.nbf>now)||
    claims.repository!==policy.repository||claims.ref!=="refs/heads/main"||claims.event_name!=="push"||claims.workflow_ref!==policy.workflow)
    throw new Error("Upload token is not authorised for this app and workflow");
  return claims;
}
function compareCode(a,b){const x=Number(a),y=Number(b);return Number.isSafeInteger(x)&&Number.isSafeInteger(y)?Math.sign(x-y):0;}
export default {
 async fetch(request,env) {
  const url=new URL(request.url);
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers:{
   "access-control-allow-origin":"*","access-control-allow-methods":"GET,PUT,OPTIONS",
   "access-control-allow-headers":"authorization,content-type,x-release-date,x-version-code","access-control-max-age":"86400"
  }});
  if(request.method==="GET"&&url.pathname==="/health")return json({ok:true,service:"NIR8 release distribution"});
  const segments=url.pathname.split("/").filter(Boolean);
  if(request.method==="PUT"&&segments.length===3&&segments[0]==="upload"){
   const [,app,version]=segments;
   if(!APPS[app]||!/^[0-9]+\.[0-9]+\.[0-9]+$/.test(version))return json({error:"Invalid app or version"},400);
   const auth=request.headers.get("authorization")||"";
   if(!auth.startsWith("Bearer "))return json({error:"GitHub Actions OIDC token required"},401);
   let claims;try{claims=await verifyGitHubToken(auth.slice(7),app)}catch(error){return json({error:error.message},403)}
   const size=Number(request.headers.get("content-length")||0);
   if(!size||size>20*1024*1024)return json({error:"APK size must be between 1 byte and 20 MiB"},413);
   const releaseDate=request.headers.get("x-release-date")||"",versionCode=Number(request.headers.get("x-version-code")||0);
   if(!/^\d{4}-\d{2}-\d{2}$/.test(releaseDate)||!Number.isSafeInteger(versionCode)||versionCode<1)return json({error:"Release date or version code is invalid"},400);
   const bytes=await request.arrayBuffer();
   if(bytes.byteLength!==size||bytes.byteLength<1000)return json({error:"Incomplete APK upload"},400);
   const digest=await crypto.subtle.digest("SHA-256",bytes),sha256=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
   const latestKey="latest:"+app,latestRaw=await env.RELEASES.get(latestKey);
   if(latestRaw&&compareCode(JSON.parse(latestRaw).versionCode,versionCode)>0)return json({error:"A newer version is already published"},409);
   const manifest={app,version,versionCode,releaseDate,size:bytes.byteLength,sha256,
    apkUrl:url.origin+"/"+app+"/"+version+".apk",repository:claims.repository,commit:claims.sha||null,publishedAt:new Date().toISOString()};
   await env.RELEASES.put("apk:"+app+":"+version,bytes,{metadata:{version,versionCode,sha256,releaseDate}});
   await env.RELEASES.put(latestKey,JSON.stringify(manifest));
   return json({ok:true,manifest});
  }
  if(request.method==="GET"&&segments.length===2&&APPS[segments[0]]&&segments[1]==="latest.json"){
   const value=await env.RELEASES.get("latest:"+segments[0]);
   return value?new Response(value,{headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","access-control-allow-origin":"*","x-content-type-options":"nosniff"}}):json({error:"No release published yet"},404);
  }
  if(request.method==="GET"&&segments.length===2&&APPS[segments[0]]&&segments[1].endsWith(".apk")){
   const version=segments[1].slice(0,-4);if(!/^[0-9]+\.[0-9]+\.[0-9]+$/.test(version))return json({error:"Invalid version"},400);
   const value=await env.RELEASES.get("apk:"+segments[0]+":"+version,"arrayBuffer");
   if(!value)return json({error:"APK not found"},404);
   return new Response(value,{headers:{"content-type":"application/vnd.android.package-archive","content-length":String(value.byteLength),
    "cache-control":"public, max-age=31536000, immutable","access-control-allow-origin":"*","x-content-type-options":"nosniff"}});
  }
  return json({error:"Not found"},404);
 }
};