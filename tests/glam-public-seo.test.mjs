import test from "node:test";
import assert from "node:assert/strict";
import {seoEndpoint,seoResponse} from "../functions/_shared/glam-seo.js";
const host="https://glam-lingerie.com";
test("sitemap only public URLs",async()=>{const s=await seoEndpoint(new Request(host+"/sitemap.xml")).text();assert.match(s,/<urlset/);assert.ok(s.includes(host+"/"));assert.ok(!s.includes("/staff")&&!s.includes("/management")&&!s.includes("/api"));});
test("robots and HEAD",async()=>{assert.match(await seoEndpoint(new Request(host+"/robots.txt")).text(),/Sitemap:/);assert.equal(await seoEndpoint(new Request(host+"/sitemap.xml",{method:"HEAD"})).text(),"");assert.equal(seoEndpoint(new Request("https://example.invalid/sitemap.xml")),null);});
test("public metadata",async()=>{const r=await seoResponse(new Request(host+"/"),new Response('<html><head><title>Old</title><meta name="description" content="old"></head><body>Preserved</body></html>',{headers:{"content-type":"text/html"}}));const h=await r.text();assert.match(h,/application\/ld\+json/);assert.equal((h.match(/name="description"/g)||[]).length,1);assert.match(h,/rel="canonical"/);assert.match(h,/Preserved/);});
test("query pages unchanged",async()=>{const h='<head><title>Detail</title></head>';const r=await seoResponse(new Request(host+"/?p=AB123"),new Response(h,{headers:{"content-type":"text/html"}}));assert.equal(await r.text(),h);});
test("private route noindex without altering status",async()=>{const r=await seoResponse(new Request(host+"/staff"),new Response("denied",{status:403}));assert.equal(r.status,403);assert.equal(r.headers.get("X-Robots-Tag"),"noindex, nofollow");});
