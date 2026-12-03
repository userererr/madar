#!/usr/bin/env python3
# usage: compare-ipa.py a.ipa b.ipa  (same entries/modes; files identical; Mach-O signature blobs identical apart from CMS)
import zipfile, struct, sys, hashlib
def blobs(b):
    """return list of (slice_off, {type: blob_bytes}) for a Mach-O / fat Mach-O"""
    out=[]
    def one(off):
        magic=struct.unpack_from('<I',b,off)[0]
        if magic not in (0xfeedfacf,0xfeedface): return
        is64=magic==0xfeedfacf; ncmds=struct.unpack_from('<I',b,off+16)[0]; p=off+(32 if is64 else 28); d={}
        for _ in range(ncmds):
            cmd,size=struct.unpack_from('<II',b,p)
            if cmd==0x1d:
                dataoff,datasize=struct.unpack_from('<II',b,p+8); sb=off+dataoff
                cnt=struct.unpack_from('>I',b,sb+8)[0]
                for k in range(cnt):
                    t,bo=struct.unpack_from('>II',b,sb+12+k*8); L=struct.unpack_from('>I',b,sb+bo+4)[0]
                    d[t]=b[sb+bo:sb+bo+L]
            p+=size
        out.append((off,d))
    m=struct.unpack_from('>I',b,0)[0]
    if m in (0xcafebabe,):
        n=struct.unpack_from('>I',b,4)[0]
        for i in range(n): one(struct.unpack_from('>I',b,8+i*20+8)[0])
    else: one(0)
    return out
def ismacho(b): return len(b)>=4 and b[:4] in (b'\xcf\xfa\xed\xfe',b'\xce\xfa\xed\xfe',b'\xca\xfe\xba\xbe')
A=zipfile.ZipFile(sys.argv[1]); B=zipfile.ZipFile(sys.argv[2])
na=[i.filename for i in A.infolist()]; nb=[i.filename for i in B.infolist()]
assert na==nb, 'entry list differs'
ma={i.filename:i.external_attr>>16 for i in A.infolist()}; mb={i.filename:i.external_attr>>16 for i in B.infolist()}
diffmode=[n for n in na if ma[n]!=mb[n]]
same=0; macho=0; bad=[]
for n in na:
    if n.endswith('/'): continue
    a=A.read(n); b=B.read(n)
    if ismacho(a):
        macho+=1
        ba=blobs(a); bb=blobs(b)
        # CodeDirectories (0, 0x1000-0x1004), requirements (2), entitlements (5,7) must match; CMS (0x10000) present in both
        for (oa,da),(ob,db) in zip(ba,bb):
            for t in set(da)|set(db):
                if t==0x10000:
                    if not (len(da.get(t,b''))>8 and len(db.get(t,b''))>8): bad.append((n,'cms missing'))
                elif da.get(t)!=db.get(t): bad.append((n,'blob %x differs'%t))
        if len(a)!=len(b): bad.append((n,'size %d vs %d'%(len(a),len(b))))
        elif a==b: same+=1
    elif a==b: same+=1
    else: bad.append((n,'content differs'))
print({'entries':len(na),'identical_files':same,'macho_checked':macho,'mode_diffs':diffmode[:5],'problems':bad[:10],'n_problems':len(bad)})
