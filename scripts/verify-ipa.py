#!/usr/bin/env python3
# usage: verify-ipa.py signed.ipa  (checks zip, CodeDirectory page/special-slot hashes, CMS, CodeResources)
# Internal validity of a signed IPA: every Mach-O's CodeDirectory page hashes and special
# slots (Info.plist, requirements, CodeResources, entitlements) match the zip contents, CMS
# present, and every hash in every _CodeSignature/CodeResources matches the file it names.
import zipfile, struct, sys, hashlib, plistlib, posixpath, json
z=zipfile.ZipFile(sys.argv[1]); names={i.filename for i in z.infolist()}
data=lambda n: z.read(n)
H={1:hashlib.sha1,2:hashlib.sha256}
def superblobs(b):
    out=[]
    def one(off,size):
        magic=struct.unpack_from('<I',b,off)[0]
        if magic not in (0xfeedfacf,0xfeedface): return
        is64=magic==0xfeedfacf; ncmds=struct.unpack_from('<I',b,off+16)[0]; p=off+(32 if is64 else 28)
        for _ in range(ncmds):
            cmd,sz=struct.unpack_from('<II',b,p)
            if cmd==0x1d:
                dataoff,_s=struct.unpack_from('<II',b,p+8); sb=off+dataoff; cnt=struct.unpack_from('>I',b,sb+8)[0]; d={}
                for k in range(cnt):
                    t,bo=struct.unpack_from('>II',b,sb+12+k*8); L=struct.unpack_from('>I',b,sb+bo+4)[0]; d[t]=b[sb+bo:sb+bo+L]
                out.append((off,d))
            p+=sz
    if struct.unpack_from('>I',b,0)[0]==0xcafebabe:
        for i in range(struct.unpack_from('>I',b,4)[0]):
            o,s=struct.unpack_from('>II',b,8+i*20+8); one(o,s)
    else: one(0,len(b))
    return out
def ismacho(b): return b[:4] in (b'\xcf\xfa\xed\xfe',b'\xce\xfa\xed\xfe',b'\xca\xfe\xba\xbe')
def bundle_of(n):
    parts=n.split('/'); best=None
    for i in range(len(parts)-1):
        if posixpath.splitext(parts[i])[1] in ('.app','.appex','.framework','.bundle','.xctest'): best='/'.join(parts[:i+1])
    return best
probs=[]; nmach=0; ncd=0; nres=0
for n in sorted(names):
    if n.endswith('/'): continue
    b=data(n)
    if not ismacho(b): continue
    nmach+=1; sbs=superblobs(b)
    if not sbs: probs.append((n,'unsigned')); continue
    bdl=bundle_of(n)
    for off,d in sbs:
        if len(d.get(0x10000,b''))<=8: probs.append((n,'no CMS'))
        for t in [0]+list(range(0x1000,0x1005)):
            cd=d.get(t)
            if not cd: continue
            ncd+=1
            ver,flags,hoff,ioff,nspec,ncode,climit,hsize,htype,_,psz=struct.unpack_from('>IIIIIIIBBBB',cd,8)
            h=H[htype]; page=1<<psz
            for i in range(ncode):
                s=off+i*page; e=off+min((i+1)*page,climit)
                if h(b[s:e]).digest()[:hsize]!=cd[hoff+i*hsize:hoff+(i+1)*hsize]: probs.append((n,'page %d'%i)); break
            def slot(k): return cd[hoff-k*hsize:hoff-(k-1)*hsize]
            main_exe = bdl and posixpath.dirname(n) in (bdl, bdl+'/Contents/MacOS')
            checks={2:d.get(2),5:d.get(5),7:d.get(7)}
            if main_exe and nspec>=1 and slot(1)!=b'\0'*hsize and (bdl+'/Info.plist') in names: checks[1]=data(bdl+'/Info.plist')
            if bdl and nspec>=3 and slot(3)!=b'\0'*hsize: checks[3]=data(bdl+'/_CodeSignature/CodeResources') if (bdl+'/_CodeSignature/CodeResources') in names else None
            for k,v in checks.items():
                if k>nspec or slot(k)==b'\0'*hsize: continue
                if v is None or h(v).digest()[:hsize]!=slot(k): probs.append((n,'special slot -%d'%k))
for n in sorted(names):
    if not n.endswith('/_CodeSignature/CodeResources'): continue
    root=n[:-len('/_CodeSignature/CodeResources')]; pl=plistlib.loads(data(n)); nres+=1
    for key,val in pl.get('files',{}).items():
        p=root+'/'+key
        if p not in names: continue  # optional entries may be absent
        dg=val if isinstance(val,bytes) else val.get('hash')
        if dg and hashlib.sha1(data(p)).digest()!=dg: probs.append((p,'files sha1'))
    for key,val in pl.get('files2',{}).items():
        if 'cdhash' in val or 'symlink' in val: continue
        p=root+'/'+key
        if p not in names: probs.append((p,'missing')); continue
        if 'hash' in val and hashlib.sha1(data(p)).digest()!=val['hash']: probs.append((p,'files2 sha1'))
        if 'hash2' in val and hashlib.sha256(data(p)).digest()!=val['hash2']: probs.append((p,'files2 sha256'))
bad=z.testzip()
print(json.dumps({'file':sys.argv[1],'entries':len(names),'zip_ok':bad is None,'macho':nmach,'code_dirs':ncd,'code_resources':nres,'problems':len(probs),'sample':probs[:5]}))
