const BASE="http://localhost:5000/api";
export const token=()=>localStorage.getItem("token");
export async function api(path,opts={}){
 const headers=new Headers(opts.headers||{});
 if (!(opts.body instanceof FormData) && !headers.has("Content-Type")) {
  headers.set("Content-Type","application/json");
 }
 const authToken=token();
 if (authToken) headers.set("Authorization",`Bearer ${authToken}`);
 const r=await fetch(BASE+path,{...opts,headers});
 let data={};
 try { data=await r.json(); } catch { data={}; }
 if (r.status===401) {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  window.location.reload();
  throw new Error("Your session expired. Please log in again.");
 }
 if(!r.ok) throw new Error(data.error || data.msg || data.message || "Request failed");
 return data;
}
