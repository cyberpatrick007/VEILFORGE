(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  let currentMode = "encrypt", stegoMode = "hide", selectedImage = null, outputBlob = null;
  let toastTimer;
  function notify(message, error = false) {
    const t = $("toast"); t.textContent = message; t.style.background = error ? "#ffb4a9" : "#d5ff9b";
    t.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
  }
  function setOutput(id, value) { const el=$(id); el.textContent=value; el.classList.remove("empty"); }
  function clearOutput(id, message="Your result will appear here.") { const el=$(id); el.textContent=message; el.classList.add("empty"); }
  async function copyFrom(id) {
    const text=$(id).textContent;
    if (!text || $(id).classList.contains("empty")) return notify("Nothing to copy yet.", true);
    try { await navigator.clipboard.writeText(text); notify("Copied to clipboard."); }
    catch { notify("Clipboard access unavailable in this browser.", true); }
  }
  function bytesToBase64(bytes) { let binary=""; for(let i=0;i<bytes.length;i+=0x8000) binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000)); return btoa(binary); }
  function base64ToBytes(value) { const binary=atob(value); return Uint8Array.from(binary,c=>c.charCodeAt(0)); }
  const enc = new TextEncoder(), dec = new TextDecoder();
  async function deriveKey(pass, salt) {
    const material=await crypto.subtle.importKey("raw",enc.encode(pass),"PBKDF2",false,["deriveKey"]);
    return crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:310000,hash:"SHA-256"},material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
  }
  document.querySelectorAll(".nav-item").forEach(btn=>btn.addEventListener("click",()=>{
    document.querySelectorAll(".nav-item").forEach(x=>x.classList.toggle("selected",x===btn));
    document.querySelectorAll(".tool-view").forEach(x=>x.classList.remove("active"));
    $("view-"+btn.dataset.tab).classList.add("active");
    const data={
      cipher:["ENCRYPTION / DECRYPTION","Text vault","Protect a message with authenticated AES-256-GCM encryption."],
      hash:["INTEGRITY / VERIFICATION","Hash studio","Generate a cryptographic digest for text or a local file."],
      stego:["INFORMATION HIDING","Image conceal","Embed a message in an image or extract a hidden message."],
      encode:["DATA TRANSFORMATIONS","Encoding lab","Convert text between common data representations."]
    }[btn.dataset.tab];
    $("panelKicker").textContent=data[0]; $("panelTitle").textContent=data[1]; $("panelDesc").textContent=data[2];
  }));
  document.querySelectorAll("[data-mode]").forEach(btn=>btn.addEventListener("click",()=>{
    currentMode=btn.dataset.mode; document.querySelectorAll("[data-mode]").forEach(x=>x.classList.toggle("active",x===btn));
    $("cipherInputLabel").textContent=currentMode==="encrypt"?"MESSAGE TO PROTECT":"ENCRYPTED PACKAGE";
    $("cipherInput").placeholder=currentMode==="encrypt"?"Write or paste your message here…":"Paste the complete VEILFORGE encrypted package…";
    $("cipherRun").innerHTML=(currentMode==="encrypt"?"Encrypt message":"Decrypt message")+" <span>↗</span>";
    $("cipherResultLabel").textContent=currentMode==="encrypt"?"ENCRYPTED PACKAGE":"DECRYPTED MESSAGE"; clearOutput("cipherOutput");
  }));
  $("cipherRun").addEventListener("click",async()=>{
    const value=$("cipherInput").value, pass=$("passphrase").value;
    if(!value.trim()||!pass) return notify("Enter both a message and a passphrase.",true);
    if(pass.length<8) return notify("Use a passphrase of at least 8 characters.",true);
    const btn=$("cipherRun"); btn.disabled=true; btn.textContent="Processing…";
    try {
      if(currentMode==="encrypt"){
        const salt=crypto.getRandomValues(new Uint8Array(16)), iv=crypto.getRandomValues(new Uint8Array(12));
        const key=await deriveKey(pass,salt), cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,enc.encode(value));
        setOutput("cipherOutput",JSON.stringify({format:"VEILFORGE-AESGCM",version:1,kdf:"PBKDF2-SHA256",iterations:310000,salt:bytesToBase64(salt),iv:bytesToBase64(iv),ciphertext:bytesToBase64(new Uint8Array(cipher))},null,2));
        notify("Message encrypted successfully.");
      } else {
        const pack=JSON.parse(value);
        if(pack.format!=="VEILFORGE-AESGCM"||pack.version!==1) throw new Error("Unsupported encrypted package format.");
        if(!pack.salt||!pack.iv||!pack.ciphertext) throw new Error("Encrypted package is incomplete.");
        const key=await deriveKey(pass,base64ToBytes(pack.salt));
        const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:base64ToBytes(pack.iv)},key,base64ToBytes(pack.ciphertext));
        setOutput("cipherOutput",dec.decode(plain)); notify("Message decrypted and authenticated.");
      }
    } catch(e) { clearOutput("cipherOutput"); notify(currentMode==="decrypt"?"Decryption failed. Check the package and passphrase.":"Encryption failed: "+e.message,true); }
    finally { btn.disabled=false; btn.innerHTML=(currentMode==="encrypt"?"Encrypt message":"Decrypt message")+" <span>↗</span>"; }
  });
  $("togglePass").addEventListener("click",()=>{const p=$("passphrase");p.type=p.type==="password"?"text":"password";$("togglePass").textContent=p.type==="password"?"SHOW":"HIDE";});
  $("cipherClear").addEventListener("click",()=>{$("cipherInput").value="";$("passphrase").value="";clearOutput("cipherOutput");});
  $("copyCipher").addEventListener("click",()=>copyFrom("cipherOutput"));
  async function digest(data, algo) { const result=await crypto.subtle.digest(algo,data); return [...new Uint8Array(result)].map(b=>b.toString(16).padStart(2,"0")).join(""); }
  const selectedHashAlgorithms = () => [...document.querySelectorAll('input[name="hashAlgo"]:checked')].map(x=>x.value);
  let lastHashRows = [], batchRows = [];
  function renderHashRows(rows) { lastHashRows=rows; setOutput("hashOutput",rows.map(r=>`${r.algorithm}\n${r.hash}`).join("\n\n")); }
  document.querySelectorAll("[data-hash-tab]").forEach(btn=>btn.addEventListener("click",()=>{
    document.querySelectorAll("[data-hash-tab]").forEach(x=>x.classList.toggle("active",x===btn));
    document.querySelectorAll(".hash-view").forEach(x=>x.classList.remove("active")); $("hash-"+btn.dataset.hashTab).classList.add("active");
  }));
  async function calculateHashes(data, algorithms) { const rows=[]; for(const algorithm of algorithms) rows.push({algorithm,hash:await digest(data,algorithm)}); return rows; }
  async function runHash(data, label) { const algos=selectedHashAlgorithms(); if(!algos.length) throw new Error("Select at least one hash algorithm."); const rows=await calculateHashes(data,algos); renderHashRows(rows.map(r=>({...r,label}))); notify("Hash values generated."); }
  $("hashRun").addEventListener("click",async()=>{if(!$("hashInput").value) return notify("Enter text to hash.",true);try{await runHash(enc.encode($("hashInput").value),"Text input");}catch(e){notify("Hash operation failed: "+e.message,true);}});
  $("hashFile").addEventListener("change",async e=>{const f=e.target.files[0];if(!f)return;try{await runHash(await f.arrayBuffer(),f.name);}catch(err){notify("Could not hash file: "+err.message,true);}});
  $("hashClear").addEventListener("click",()=>{$("hashInput").value="";$("hashFile").value="";lastHashRows=[];clearOutput("hashOutput");});
  $("copyHash").addEventListener("click",()=>copyFrom("hashOutput"));
  $("exportHash").addEventListener("click",()=>{if(!lastHashRows.length)return notify("Generate hashes before exporting.",true);downloadText("veilforge-hashes.txt",lastHashRows.map(r=>`${r.label||"Input"}\t${r.algorithm}\t${r.hash}`).join("\n"));});
  function downloadText(name,content,type="text/plain") { const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000); }
  $("compareRun").addEventListener("click",()=>{const a=$("compareHashA").value.trim().toLowerCase(),b=$("compareHashB").value.trim().toLowerCase();if(!a||!b)return notify("Enter both hash values.",true);const valid=/^[0-9a-f]+$/.test(a)&&/^[0-9a-f]+$/.test(b);const match=valid&&a.length===b.length&&a===b;setOutput("compareOutput",match?"MATCH — both hash values are identical.":"NO MATCH — the supplied values differ or contain invalid hexadecimal characters.");notify(match?"Hashes match.":"Hashes do not match.",!match);});
  $("integrityRun").addEventListener("click",async()=>{const file=$("integrityFile").files[0],expected=$("integrityExpected").value.trim().toLowerCase();if(!file||!expected)return notify("Choose a file and enter the expected hash.",true);try{const actual=await digest(await file.arrayBuffer(),$("integrityAlgo").value),match=/^[0-9a-f]+$/.test(expected)&&actual===expected;setOutput("integrityOutput",`File: ${file.name}\nAlgorithm: ${$("integrityAlgo").value}\nCalculated: ${actual}\n\n${match?"INTEGRITY VERIFIED — hash matches.":"INTEGRITY CHECK FAILED — hash does not match."}`);notify(match?"File integrity verified.":"Integrity check failed.",!match);}catch(e){notify("Verification failed: "+e.message,true);}});
  async function createHmac() { const message=$("hmacMessage").value,secret=$("hmacSecret").value,algo=$("hmacAlgo").value;if(!message||!secret)throw new Error("Enter a message and secret key.");const key=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:algo},false,["sign","verify"]);const sig=await crypto.subtle.sign("HMAC",key,enc.encode(message));return {key,signature:sig,hex:[...new Uint8Array(sig)].map(b=>b.toString(16).padStart(2,"0")).join("")}; }
  $("hmacGenerate").addEventListener("click",async()=>{try{const result=await createHmac();setOutput("hmacOutput",result.hex);notify("HMAC generated.");}catch(e){notify(e.message,true);}});
  $("hmacVerify").addEventListener("click",async()=>{try{const result=await createHmac(),expected=$("hmacExpected").value.trim(),algo=$("hmacAlgo").value;let match=false;if(/^[0-9a-fA-F]+$/.test(expected)&&expected.length===result.hex.length){const expectedBytes=Uint8Array.from(expected.match(/.{2}/g),x=>parseInt(x,16));match=await crypto.subtle.verify("HMAC",result.key,expectedBytes,enc.encode($("hmacMessage").value));}setOutput("hmacOutput",`${match?"VERIFIED — HMAC matches.":"NOT VERIFIED — HMAC does not match."}\nCalculated: ${result.hex}`);notify(match?"HMAC verified.":"HMAC verification failed.",!match);}catch(e){notify(e.message,true);}});
  $("copyHmac").addEventListener("click",()=>copyFrom("hmacOutput"));
  $("batchRun").addEventListener("click",async()=>{const files=[...$("batchFiles").files];if(!files.length)return notify("Select one or more files.",true);const algo=$("batchAlgo").value;try{batchRows=[];for(const file of files)batchRows.push({file:file.name,size:file.size,algorithm:algo,hash:await digest(await file.arrayBuffer(),algo)});setOutput("batchOutput",batchRows.map(r=>`${r.file} (${r.size} bytes)\n${r.algorithm}: ${r.hash}`).join("\n\n"));notify(`Hashed ${batchRows.length} file(s).`);}catch(e){notify("Batch hashing failed: "+e.message,true);}});
  $("batchExport").addEventListener("click",()=>{if(!batchRows.length)return notify("Run batch hashing before exporting.",true);const rows=[["filename","size_bytes","algorithm","hash"],...batchRows.map(r=>[r.file,r.size,r.algorithm,r.hash])];const csv=rows.map(row=>row.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(",")).join("\n");downloadText("veilforge-batch-hashes.csv",csv,"text/csv");});
  $("identifyRun").addEventListener("click",()=>{const value=$("identifyInput").value.trim().replace(/\s/g,"");if(!value)return notify("Paste a hash to inspect.",true);if(!/^[0-9a-fA-F]+$/.test(value)){setOutput("identifyOutput","Input is not a plain hexadecimal string. This identifier supports hexadecimal digests only.");return;}const suggestions={32:["MD5","NTLM"],40:["SHA-1","RIPEMD-160"],56:["SHA-224"],64:["SHA-256","SHA3-256","BLAKE2s-256"],96:["SHA-384","SHA3-384"],128:["SHA-512","SHA3-512","BLAKE2b-512"]}[value.length]||[];setOutput("identifyOutput",suggestions.length?`Length: ${value.length} hexadecimal characters (${value.length/2} bytes)\nPossible formats (not definitive):\n• ${suggestions.join("\n• ")}\n\nLength alone cannot reliably identify a hash algorithm.`:`No common digest-length suggestion found for ${value.length} hexadecimal characters.`);});
  document.querySelectorAll("[data-stegomode]").forEach(btn=>btn.addEventListener("click",()=>{stegoMode=btn.dataset.stegomode;document.querySelectorAll("[data-stegomode]").forEach(x=>x.classList.toggle("active",x===btn));$("hideFields").hidden=stegoMode!=="hide";$("stegoRun").innerHTML=(stegoMode==="hide"?"Hide message":"Reveal message")+" <span>↗</span>";clearOutput("stegoOutput", "Select an image to begin.");$("downloadStego").disabled=true;}));
  $("stegoImage").addEventListener("change",e=>{const f=e.target.files[0];if(!f)return;if(!f.type.startsWith("image/"))return notify("Choose a valid image file.",true);selectedImage=f;$("imageName").textContent=f.name;clearOutput("stegoOutput","Image ready. Choose an operation.");});
  const MAGIC=[86,70,71,49], END=[0,0,0,0];
  function loadImage(file){return new Promise((resolve,reject)=>{const url=URL.createObjectURL(file),img=new Image();img.onload=()=>{URL.revokeObjectURL(url);resolve(img)};img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error("The selected image could not be opened."))};img.src=url;});}
  function writeBits(data, pixels) {let bitIndex=0;for(let i=0;i<data.length;i++){for(let bit=7;bit>=0;bit--){if(bitIndex>=pixels.length)throw new Error("Image does not have enough capacity for this message.");pixels[bitIndex]=(pixels[bitIndex]&254)|((data[i]>>bit)&1);bitIndex++;}}}
  function readBytes(pixels, count) {const out=new Uint8Array(count);let p=0;for(let i=0;i<count;i++){let b=0;for(let bit=0;bit<8;bit++)b=(b<<1)|(pixels[p++]&1);out[i]=b;}return out;}
  $("stegoRun").addEventListener("click",async()=>{
    if(!selectedImage)return notify("Choose an image first.",true);
    try{
      const img=await loadImage(selectedImage),canvas=$("stegoCanvas"),ctx=canvas.getContext("2d",{willReadFrequently:true});
      canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;ctx.drawImage(img,0,0);
      const image=ctx.getImageData(0,0,canvas.width,canvas.height), rgba=image.data, channels=[];
      for(let i=0;i<rgba.length;i++)if(i%4!==3)channels.push(i);
      if(stegoMode==="hide"){
        const message=enc.encode($("stegoMessage").value);if(!message.length)return notify("Enter a message to hide.",true);
        const payload=new Uint8Array(8+message.length);payload.set(MAGIC,0);new DataView(payload.buffer).setUint32(4,message.length,false);payload.set(message,8);
        if(payload.length*8>channels.length)throw new Error("Message is too large for this image. Choose a larger image or shorter message.");
        const channelArray=Uint8Array.from(channels.map(i=>rgba[i]));writeBits(payload,channelArray);channels.forEach((idx,i)=>rgba[idx]=channelArray[i]);
        ctx.putImageData(image,0,0);outputBlob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
        if(!outputBlob)throw new Error("Could not create PNG output.");
        setOutput("stegoOutput",`Message embedded successfully.\nImage: ${canvas.width} × ${canvas.height}\nPayload: ${message.length} bytes\nOutput format: PNG`);
        $("downloadStego").disabled=false;notify("Hidden message image is ready.");
      }else{
        const channelArray=Uint8Array.from(channels.map(i=>rgba[i]));const header=readBytes(channelArray,8);
        if(!MAGIC.every((v,i)=>header[i]===v))throw new Error("No VEILFORGE message was detected in this image.");
        const length=new DataView(header.buffer).getUint32(4,false);
        if(length>Math.floor(channelArray.length/8)-8)throw new Error("Image payload length is invalid.");
        const payload=readBytes(channelArray.subarray(64),length);
        setOutput("stegoOutput",dec.decode(payload));notify("Message extracted.");
      }
    }catch(e){setOutput("stegoOutput","Error: "+e.message);notify(e.message,true);}
  });
  $("downloadStego").addEventListener("click",()=>{if(!outputBlob)return;const url=URL.createObjectURL(outputBlob),a=document.createElement("a");a.href=url;a.download="veilforge-concealed.png";a.click();URL.revokeObjectURL(url);});
  $("stegoClear").addEventListener("click",()=>{selectedImage=null;outputBlob=null;$("stegoImage").value="";$("imageName").textContent="No image selected";$("stegoMessage").value="";$("downloadStego").disabled=true;clearOutput("stegoOutput","Select an image to begin.");});
  $("encodeRun").addEventListener("click",()=>{const v=$("encodeInput").value,mode=$("encodeMode").value;if(!v)return notify("Enter text to transform.",true);try{let out;switch(mode){case"b64e":out=bytesToBase64(enc.encode(v));break;case"b64d":out=dec.decode(base64ToBytes(v));break;case"urle":out=encodeURIComponent(v);break;case"urld":out=decodeURIComponent(v);break;case"hex":out=[...enc.encode(v)].map(b=>b.toString(16).padStart(2,"0")).join("");break;case"unhex":if(v.replace(/\s/g,"").length%2||!/^[0-9a-fA-F\s]*$/.test(v))throw new Error("Enter valid hexadecimal pairs.");out=dec.decode(Uint8Array.from(v.replace(/\s/g,"").match(/.{2}/g)||[],x=>parseInt(x,16)));break;}setOutput("encodeOutput",out);notify("Transformation complete.");}catch(e){clearOutput("encodeOutput");notify("Could not transform input: "+e.message,true);}});
  $("encodeClear").addEventListener("click",()=>{$("encodeInput").value="";clearOutput("encodeOutput");});
  $("copyEncode").addEventListener("click",()=>copyFrom("encodeOutput"));
  $("themeBtn").addEventListener("click",()=>{document.body.classList.toggle("light");notify("Theme switch is available in a future update.");});
})();