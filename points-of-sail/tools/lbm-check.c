// CPU copy of the CFD tunnel (src/cfd), for measuring lift and separation against angle of attack.
// Build: gcc -O3 -o lbm-check lbm-check.c -lm
// Run:   ./lbm-check sail|wing <attack deg> <thickness> <tau> <Smagorinsky C> <steps> <offset cells> <0 simple|1 interpolated bounce-back> [chord cells] [camber] [wall damping cells]
// Prints mean lift (CL), its spread (sd), drag (CD) and rev: the share of the aft lee side with reversed (separated) time-averaged flow. IMG=out.ppm saves the speed field.
// CPU replica of the app's LBM tunnel (D2Q9 BGK + Smagorinsky, bounce-back), for measuring lift vs angle.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#define NX 305
#define NY 227
#ifndef FARK
#define FARK 1.0
#endif
static const int CX[9]={0,1,0,-1,0,1,-1,-1,1}, CY[9]={0,0,1,0,-1,1,1,-1,-1}, OPP[9]={0,3,4,1,2,7,8,5,6};
static const double W[9]={4./9,1./9,1./9,1./9,1./9,1./36,1./36,1./36,1./36};
static double fa[NX*NY*9], fb[NX*NY*9];
static unsigned char solid[NX*NY];
static double qd[NX*NY*9];
static double pullA[NX*NY];
static double csA[NX*NY];
static double avx[NX*NY], avy[NX*NY]; // interpolated bounce-back: wall distance fraction per link (-1: none)
static double feq(int i,double rho,double ux,double uy){double cu=CX[i]*ux+CY[i]*uy;return W[i]*rho*(1+3*cu+4.5*cu*cu-1.5*(ux*ux+uy*uy));}
// shape: polygon (closed) or polyline
#define MAXP 400
static double px[MAXP],py[MAXP]; static int np; static int closed;
static double segd(double x,double y,double ax,double ay,double bx,double by){double abx=bx-ax,aby=by-ay;double t=((x-ax)*abx+(y-ay)*aby)/fmax(abx*abx+aby*aby,1e-12);t=fmin(1,fmax(0,t));double dx=x-ax-abx*t,dy=y-ay-aby*t;return sqrt(dx*dx+dy*dy);}
static int inpoly(double x,double y){int c=0;for(int i=0,j=np-1;i<np;j=i++){if(((py[i]>y)!=(py[j]>y))&&(x<(px[j]-px[i])*(y-py[i])/(py[j]-py[i])+px[i]))c=!c;}return c;}
static int isSolid(double x,double y){ if(closed) return inpoly(x,y); double d=1e9; for(int i=0;i+1<np;i++) d=fmin(d,segd(x,y,px[i],py[i],px[i+1],py[i+1])); return d<1.0; }
int main(int argc,char**argv){
  // args: shape(sail|wing) alpha(deg) thick(frac) tau0 cs steps offset(cells) bb(0 simple,1 interp) chord(cells) camber(frac)
  const char*shape=argv[1]; double alpha=atof(argv[2])*M_PI/180, thick=atof(argv[3]), tau0=atof(argv[4]), CS=atof(argv[5]);
  int steps=atoi(argv[6]); double off=atof(argv[7]); int bb=atoi(argv[8]); double chord=argc>9?atof(argv[9]):120/2.2; double cam=argc>10?atof(argv[10]):10/120.0; double wd=argc>11?atof(argv[11]):0;
  double U=0.09; double lex=250/2.2-chord*0.45+off, ley=NY/2.0+off*0.7;
  // camber line like the app (max depth at 0.38), chord at angle alpha below the flow -> lift +y (suction side +y)
  double p=0.38; int N=60;
  double ca=cos(alpha), sa=sin(alpha);
  #define CAM(k) ((k)<p? (2*p*(k)-(k)*(k))/(p*p) : (1-2*p+2*p*(k)-(k)*(k))/((1-p)*(1-p)))
  // local frame: s along chord, n toward suction side. world: x = lex + s*ca + n*sa ; y = ley - s*sa + n*ca
  closed = strcmp(shape,"wing")==0;
  if(!closed){ np=N+1; for(int i=0;i<=N;i++){double k=(double)i/N, s=k*chord, n=cam*chord*CAM(k); px[i]=lex+s*ca+n*sa; py[i]=ley-s*sa+n*ca;} }
  else { np=0; // upper surface LE->TE then lower TE->LE; cosine spacing
    for(int pass=0;pass<2;pass++) for(int i=0;i<=N;i++){ int ii = pass==0? i : N-i; double b=M_PI*ii/N; double k=0.5*(1-cos(b));
      double s=k*chord; double yc=cam*chord*CAM(k);
      double yt=5*thick*chord*(0.2969*sqrt(k)-0.1260*k-0.3516*k*k+0.2843*k*k*k-0.1036*k*k*k*k);
      // slope of camber line
      double dk=1e-4, k2=fmin(1,k+dk), k1=fmax(0,k-dk); double dyc=(cam*chord*CAM(k2)-cam*chord*CAM(k1))/((k2-k1)*chord); double th=atan(dyc);
      double ss = s + (pass==0?-1:1)*yt*sin(th), nn = yc + (pass==0?1:-1)*yt*cos(th);
      if(pass==1 && (ii==N||ii==0)) continue;
      px[np]=lex+ss*ca+nn*sa; py[np]=ley-ss*sa+nn*ca; np++; }
  }
  for(int y=0;y<NY;y++)for(int x=0;x<NX;x++) solid[y*NX+x]=isSolid(x+0.5,y+0.5);
  // wall damping of the Smagorinsky constant: CS * (1 - exp(-d/wd))^2 by distance d to the body
  for(int y=0;y<NY;y++)for(int x=0;x<NX;x++){ double d=1e9; int lim = np; for(int i=0;i<lim;i++){int j=(i+1)%np; if(!closed&&i==np-1) break; d=fmin(d,segd(x+0.5,y+0.5,px[i],py[i],px[j],py[j]));}
    double k = wd>0? 1-exp(-d/wd) : 1; csA[y*NX+x]=CS*k; }
  // link fractions for interpolated bounce-back (Bouzidi): bisection along each link to the boundary
  for(int y=0;y<NY;y++)for(int x=0;x<NX;x++)for(int i=0;i<9;i++){ qd[(y*NX+x)*9+i]=-1; if(solid[y*NX+x]||i==0) continue; int qx=x+CX[i],qy=y+CY[i]; if(qx<0||qy<0||qx>=NX||qy>=NY||!solid[qy*NX+qx]) continue;
      double lo=0,hi=1; for(int it=0;it<20;it++){double m=(lo+hi)/2; if(isSolid(x+0.5+CX[i]*m,y+0.5+CY[i]*m)) hi=m; else lo=m;} qd[(y*NX+x)*9+i]=(lo+hi)/2; }
  for(int c=0;c<NX*NY;c++)for(int i=0;i<9;i++) fa[c*9+i]=feq(i,1,U,0);
  double *f=fa,*g=fb; double sx=0,sy=0,sxx=0,syy=0; int cnt=0; double rev=0; int revn=0;
  double cxp=250/2.2, cyp=NY/2.0; double far0=165/2.2*FARK, far1=345/2.2*FARK, fars=0.002*2.2;
  #define SS(e0,e1,v) ({double tt=fmin(1,fmax(0,((v)-(e0))/((e1)-(e0)))); tt*tt*(3-2*tt);})
  for(int y=0;y<NY;y++)for(int x=0;x<NX;x++){ double gx=(double)x/NX, gy=(double)y/NY;
    double sponge=fmax(SS(0.8,1.0,gx),fmax(SS(0.12,0.0,gy),SS(0.88,1.0,gy)));
    double far=SS(far0,far1,hypot(x-cxp,y-cyp)); pullA[y*NX+x]=fmax(sponge*0.08,far*fars); }
  for(int t=0;t<steps;t++){
    double Fx=0,Fy=0;
    for(int y=0;y<NY;y++)for(int x=0;x<NX;x++){ int c=y*NX+x; double *o=&g[c*9];
      if(solid[c]){ for(int i=0;i<9;i++) o[i]=feq(i,1,0,0); continue; }
      double fi[9];
      for(int i=0;i<9;i++){ int qx=x-CX[i], qy=y-CY[i];
        if(qx<0||qy<0||qx>=NX||qy>=NY){ if(qx>=NX){int yy=qy<0?0:qy>=NY?NY-1:qy; fi[i]=f[(yy*NX+NX-2)*9+i];} else fi[i]=feq(i,1,U,0); }
        else if(solid[qy*NX+qx]){ int j=OPP[i]; double fo=f[c*9+j]; // population that left toward the wall
          if(bb==1){ double q=qd[c*9+j]; if(q<0) q=0.5;
            int bx=x-CX[j], by=y-CY[j]; int bc = (bx>=0&&by>=0&&bx<NX&&by<NY&&!solid[by*NX+bx])? by*NX+bx : -1;
            if(q<0.5 && bc>=0) fi[i]=2*q*fo+(1-2*q)*f[bc*9+j];
            else if(q>=0.5) fi[i]=fo/(2*q)+(2*q-1)/(2*q)*f[c*9+i];
            else fi[i]=fo; }
          else fi[i]=fo;
          Fx += CX[j]*(fo+fi[i]); Fy += CY[j]*(fo+fi[i]); }
        else fi[i]=f[(qy*NX+qx)*9+i]; }
      double rho=0,mx=0,my=0; for(int i=0;i<9;i++){rho+=fi[i];mx+=fi[i]*CX[i];my+=fi[i]*CY[i];}
      if(rho<1e-3)rho=1e-3; double ux=mx/rho,uy=my/rho; double s=sqrt(ux*ux+uy*uy); if(s>0.3){ux*=0.3/s;uy*=0.3/s;}
      double pxx=0,pyy=0,pxy=0; for(int i=0;i<9;i++){double ne=fi[i]-feq(i,rho,ux,uy);pxx+=CX[i]*CX[i]*ne;pyy+=CY[i]*CY[i]*ne;pxy+=CX[i]*CY[i]*ne;}
      double q=sqrt(pxx*pxx+pyy*pyy+2*pxy*pxy); double cs=csA[c]; double tau=0.5*(tau0+sqrt(tau0*tau0+18*1.41421356*cs*cs*q/rho)); double om=1/tau;
      int inlet = x==0;
      for(int i=0;i<9;i++) o[i]= inlet? feq(i,1,U,0) : fi[i]+(feq(i,rho,ux,uy)-fi[i])*om;
      double pull=pullA[c];
      if(pull>0) for(int i=0;i<9;i++) o[i]+= (feq(i,1,U,0)-o[i])*pull;
      if(t>=steps-3000){ avx[c]+=ux; avy[c]+=uy; }
    }
    double *tmp=f;f=g;g=tmp;
    if(t>=steps-3000){ double q=0.5*U*U*chord; double cl=Fy/q, cd=Fx/q; sx+=cl;sxx+=cl*cl;sy+=cd;syy+=cd*cd;cnt++; }
  }
  if(getenv("IMG")){ FILE*fp=fopen(getenv("IMG"),"wb"); fprintf(fp,"P6 %d %d 255\n",NX,NY);
    for(int y=NY-1;y>=0;y--)for(int x=0;x<NX;x++){int c=y*NX+x; unsigned char r,gg,b; if(solid[c]){r=0;gg=0;b=0;} else {
      double rho=0,mx=0,my=0; for(int i=0;i<9;i++){rho+=f[c*9+i];mx+=f[c*9+i]*CX[i];my+=f[c*9+i]*CY[i];}
      double ux=mx/rho/U, uy=my/rho/U; double sp=sqrt(ux*ux+uy*uy); double v=fmin(1,sp/1.6);
      if(ux<0){r=255;gg=(unsigned char)(255*(1-fmin(1,-ux*2)));b=gg;} else {r=(unsigned char)(255*v);gg=(unsigned char)(255*v);b=(unsigned char)(255*fmin(1,v*1.2));}}
      fputc(r,fp);fputc(gg,fp);fputc(b,fp);} fclose(fp);}
  // time-averaged reversed flow: cells 1.5-4 cells off the suction surface, 30-95% chord
  for(int y=0;y<NY;y++)for(int x=0;x<NX;x++){ int c=y*NX+x; if(solid[c]) continue; double lx=x+0.5-lex, ly=y+0.5-ley; double s2=lx*ca-ly*sa, n2=lx*sa+ly*ca; double k=s2/chord;
    if(k>0.3&&k<0.95){ double ysurf=cam*chord*CAM(k)+(closed?5*thick*chord*(0.2969*sqrt(k)-0.1260*k-0.3516*k*k+0.2843*k*k*k-0.1036*k*k*k*k):1); if(n2>ysurf+1.5&&n2<ysurf+4){ revn++; if(avx[c]*ca-avy[c]*sa<0) rev+=1; } } }
  double m=sx/cnt, sd=sqrt(fmax(0,sxx/cnt-m*m)); double md=sy/cnt;
  printf("%s t=%.2f a=%5.1f off=%.2f bb=%d tau=%.3f cs=%.2f wd=%.0f  CL=%6.3f sd=%5.3f  CD=%6.3f  L/D=%5.2f rev=%.2f\n",shape,thick,atof(argv[2]),off,bb,tau0,CS,wd,m,sd,md,m/md,revn?rev/revn:0);
  return 0;
}
