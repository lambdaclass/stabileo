import{bh as Ht,bi as so,bj as Gt,aB as lo,C as nt,ac as co,bk as ct,bl as je,bm as wt,bn as Gi,Q as hn,bo as or,bp as Vi,bq as Nt,br as dt,bs as ln,bt as Xt,D as kt,ab as Dt,ae as Cn,V as ye,bu as fo,bv as ki,bw as uo,bx as ho,by as vn,bz as po,bA as mo,bB as _o,bC as go,bD as vo,bE as So,bF as Eo,bG as Mo,bH as xo,bI as To,bJ as bo,bK as Ao,bL as Ro,bM as Co,bN as Po,bO as wo,bP as ui,bQ as Lo,bR as jn,bS as Lt,bT as Un,bU as Do,bV as $t,bW as Uo,bX as yo,bY as xi,bZ as Io,b_ as Ti,b$ as No,c0 as Oo,c1 as Fo,c2 as Bo,c3 as Ho,a4 as Vt,K as tt,o as Wn,a as hi,c as yt,c4 as On,c5 as Go,c6 as Wt,c7 as Tn,c8 as pn,c9 as Vn,ca as jt,cb as mn,cc as Vo,cd as en,F as zi,ce as ko,O as sr,cf as ot,cg as zo,E as Fn,ch as Wo,ci as Qn,cj as zt,ck as cn,cl as Pn,cm as Xo,cn as Yo,co as Ko,cp as sn,a7 as ze,z as lr,cq as cr,cr as fr,cs as dr,ct as kn,cu as ur,cv as hr,cw as qo,cx as Zo,cy as jo,cz as Qo,cA as Jo,cB as $o,cC as es,cD as ts,cE as Wi,cF as ns,cG as Bn,cH as is,cI as Xi,cJ as Yi,cK as Ki,cL as bi,cM as Xn,cN as qi,cO as as,Z as Ai,cP as pi,ax as pr,cQ as mr,cR as _r,cS as rs,cT as gr,cU as os,cV as ss,cW as ls,cX as cs,cY as vr,cZ as fs,c_ as ds,c$ as us,d0 as Jn,d1 as $n,d2 as ei,d3 as ti,d4 as Zi,d5 as ji,d6 as Qi,d7 as Ji,d8 as $i,d9 as ea,da as ta,db as na,dc as ia,dd as mi,de as aa,df as ra,dg as oa,dh as sa,di as la,dj as ca,dk as fa,dl as da,dm as ua,dn as ha,dp as pa,dq as ma,dr as _a,ds as ga,dt as va,du as Sa,dv as Ea,dw as Ma,dx as xa,dy as Ta,dz as _i,dA as ba,dB as Sr,dC as Aa,dD as Er,dE as Ra,dF as Ct,dG as hs,dH as Mr,dI as xr,dJ as Tr,dK as br,dL as Ar,dM as Rr,dN as Cr,dO as ni,dP as ii,dQ as ps,dR as ms,dS as Pr,dT as wn,dU as _n,w as _s,dV as gs,dW as vs,dX as Ss,dY as Es,dZ as Ms,d_ as xs,d$ as Ts,e0 as bs,e1 as As,e2 as gi,y as wr,S as Ri,x as Lr,v as Dr,q as Rs,M as Cs,e3 as Ps,H as un,e4 as fn,a5 as Ca,aE as Pa,ad as ws,e5 as Ls}from"./coordinate-system-Cx8FGKmf.js";import{s as Ds,g as Ur,t as Us,a as ys,P as Is,I as re,d as Ns,f as Os,h as wa,l as Fs,i as Bs,j as Hs,n as Gs,v as La,a4 as Vs,w as pe,x as ks,y as zs,B as me,F as he,ab as _e}from"./index-C_nlm9PP.js";/**
 * @license
 * Copyright 2010-2026 Three.js Authors
 * SPDX-License-Identifier: MIT
 */function yr(){let e=null,t=!1,n=null,i=null;function o(r,l){i=e.requestAnimationFrame(o),n(r,l)}return{start:function(){t!==!0&&n!==null&&e!==null&&(i=e.requestAnimationFrame(o),t=!0)},stop:function(){e!==null&&e.cancelAnimationFrame(i),t=!1},setAnimationLoop:function(r){n=r},setContext:function(r){e=r}}}function Ws(e){const t=new WeakMap;function n(u,T){const _=u.array,I=u.usage,P=_.byteLength,m=e.createBuffer();e.bindBuffer(T,m),e.bufferData(T,_,I),u.onUploadCallback();let x;if(_ instanceof Float32Array)x=e.FLOAT;else if(typeof Float16Array<"u"&&_ instanceof Float16Array)x=e.HALF_FLOAT;else if(_ instanceof Uint16Array)u.isFloat16BufferAttribute?x=e.HALF_FLOAT:x=e.UNSIGNED_SHORT;else if(_ instanceof Int16Array)x=e.SHORT;else if(_ instanceof Uint32Array)x=e.UNSIGNED_INT;else if(_ instanceof Int32Array)x=e.INT;else if(_ instanceof Int8Array)x=e.BYTE;else if(_ instanceof Uint8Array)x=e.UNSIGNED_BYTE;else if(_ instanceof Uint8ClampedArray)x=e.UNSIGNED_BYTE;else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: "+_);return{buffer:m,type:x,bytesPerElement:_.BYTES_PER_ELEMENT,version:u.version,size:P}}function i(u,T,_){const I=T.array,P=T.updateRanges;if(e.bindBuffer(_,u),P.length===0)e.bufferSubData(_,0,I);else{P.sort((x,N)=>x.start-N.start);let m=0;for(let x=1;x<P.length;x++){const N=P[m],W=P[x];W.start<=N.start+N.count+1?N.count=Math.max(N.count,W.start+W.count-N.start):(++m,P[m]=W)}P.length=m+1;for(let x=0,N=P.length;x<N;x++){const W=P[x];e.bufferSubData(_,W.start*I.BYTES_PER_ELEMENT,I,W.start,W.count)}T.clearUpdateRanges()}T.onUploadCallback()}function o(u){return u.isInterleavedBufferAttribute&&(u=u.data),t.get(u)}function r(u){u.isInterleavedBufferAttribute&&(u=u.data);const T=t.get(u);T&&(e.deleteBuffer(T.buffer),t.delete(u))}function l(u,T){if(u.isInterleavedBufferAttribute&&(u=u.data),u.isGLBufferAttribute){const I=t.get(u);(!I||I.version<u.version)&&t.set(u,{buffer:u.buffer,type:u.type,bytesPerElement:u.elementSize,version:u.version});return}const _=t.get(u);if(_===void 0)t.set(u,n(u,T));else if(_.version<u.version){if(_.size!==u.array.byteLength)throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");i(_.buffer,u,T),_.version=u.version}}return{get:o,remove:r,update:l}}var Xs=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,Ys=`#ifdef USE_ALPHAHASH
	const float ALPHA_HASH_SCALE = 0.05;
	float hash2D( vec2 value ) {
		return fract( 1.0e4 * sin( 17.0 * value.x + 0.1 * value.y ) * ( 0.1 + abs( sin( 13.0 * value.y + value.x ) ) ) );
	}
	float hash3D( vec3 value ) {
		return hash2D( vec2( hash2D( value.xy ), value.z ) );
	}
	float getAlphaHashThreshold( vec3 position ) {
		float maxDeriv = max(
			length( dFdx( position.xyz ) ),
			length( dFdy( position.xyz ) )
		);
		float pixScale = 1.0 / ( ALPHA_HASH_SCALE * maxDeriv );
		vec2 pixScales = vec2(
			exp2( floor( log2( pixScale ) ) ),
			exp2( ceil( log2( pixScale ) ) )
		);
		vec2 alpha = vec2(
			hash3D( floor( pixScales.x * position.xyz ) ),
			hash3D( floor( pixScales.y * position.xyz ) )
		);
		float lerpFactor = fract( log2( pixScale ) );
		float x = ( 1.0 - lerpFactor ) * alpha.x + lerpFactor * alpha.y;
		float a = min( lerpFactor, 1.0 - lerpFactor );
		vec3 cases = vec3(
			x * x / ( 2.0 * a * ( 1.0 - a ) ),
			( x - 0.5 * a ) / ( 1.0 - a ),
			1.0 - ( ( 1.0 - x ) * ( 1.0 - x ) / ( 2.0 * a * ( 1.0 - a ) ) )
		);
		float threshold = ( x < ( 1.0 - a ) )
			? ( ( x < a ) ? cases.x : cases.y )
			: cases.z;
		return clamp( threshold , 1.0e-6, 1.0 );
	}
#endif`,Ks=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,qs=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,Zs=`#ifdef USE_ALPHATEST
	#ifdef ALPHA_TO_COVERAGE
	diffuseColor.a = smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a );
	if ( diffuseColor.a == 0.0 ) discard;
	#else
	if ( diffuseColor.a < alphaTest ) discard;
	#endif
#endif`,js=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,Qs=`#ifdef USE_AOMAP
	float ambientOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;
	reflectedLight.indirectDiffuse *= ambientOcclusion;
	#if defined( USE_CLEARCOAT ) 
		clearcoatSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_SHEEN ) 
		sheenSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_ENVMAP ) && defined( STANDARD )
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );
	#endif
#endif`,Js=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,$s=`#ifdef USE_BATCHING
	#if ! defined( GL_ANGLE_multi_draw )
	#define gl_DrawID _gl_DrawID
	uniform int _gl_DrawID;
	#endif
	uniform highp sampler2D batchingTexture;
	uniform highp usampler2D batchingIdTexture;
	mat4 getBatchingMatrix( const in float i ) {
		int size = textureSize( batchingTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( batchingTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( batchingTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( batchingTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( batchingTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
	float getIndirectIndex( const in int i ) {
		int size = textureSize( batchingIdTexture, 0 ).x;
		int x = i % size;
		int y = i / size;
		return float( texelFetch( batchingIdTexture, ivec2( x, y ), 0 ).r );
	}
#endif
#ifdef USE_BATCHING_COLOR
	uniform sampler2D batchingColorTexture;
	vec4 getBatchingColor( const in float i ) {
		int size = textureSize( batchingColorTexture, 0 ).x;
		int j = int( i );
		int x = j % size;
		int y = j / size;
		return texelFetch( batchingColorTexture, ivec2( x, y ), 0 );
	}
#endif`,el=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( getIndirectIndex( gl_DrawID ) );
#endif`,tl=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,nl=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,il=`float G_BlinnPhong_Implicit( ) {
	return 0.25;
}
float D_BlinnPhong( const in float shininess, const in float dotNH ) {
	return RECIPROCAL_PI * ( shininess * 0.5 + 1.0 ) * pow( dotNH, shininess );
}
vec3 BRDF_BlinnPhong( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 specularColor, const in float shininess ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( specularColor, 1.0, dotVH );
	float G = G_BlinnPhong_Implicit( );
	float D = D_BlinnPhong( shininess, dotNH );
	return F * ( G * D );
} // validated`,al=`#ifdef USE_IRIDESCENCE
	const mat3 XYZ_TO_REC709 = mat3(
		 3.2404542, -0.9692660,  0.0556434,
		-1.5371385,  1.8760108, -0.2040259,
		-0.4985314,  0.0415560,  1.0572252
	);
	vec3 Fresnel0ToIor( vec3 fresnel0 ) {
		vec3 sqrtF0 = sqrt( fresnel0 );
		return ( vec3( 1.0 ) + sqrtF0 ) / ( vec3( 1.0 ) - sqrtF0 );
	}
	vec3 IorToFresnel0( vec3 transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - vec3( incidentIor ) ) / ( transmittedIor + vec3( incidentIor ) ) );
	}
	float IorToFresnel0( float transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - incidentIor ) / ( transmittedIor + incidentIor ));
	}
	vec3 evalSensitivity( float OPD, vec3 shift ) {
		float phase = 2.0 * PI * OPD * 1.0e-9;
		vec3 val = vec3( 5.4856e-13, 4.4201e-13, 5.2481e-13 );
		vec3 pos = vec3( 1.6810e+06, 1.7953e+06, 2.2084e+06 );
		vec3 var = vec3( 4.3278e+09, 9.3046e+09, 6.6121e+09 );
		vec3 xyz = val * sqrt( 2.0 * PI * var ) * cos( pos * phase + shift ) * exp( - pow2( phase ) * var );
		xyz.x += 9.7470e-14 * sqrt( 2.0 * PI * 4.5282e+09 ) * cos( 2.2399e+06 * phase + shift[ 0 ] ) * exp( - 4.5282e+09 * pow2( phase ) );
		xyz /= 1.0685e-7;
		vec3 rgb = XYZ_TO_REC709 * xyz;
		return rgb;
	}
	vec3 evalIridescence( float outsideIOR, float eta2, float cosTheta1, float thinFilmThickness, vec3 baseF0 ) {
		vec3 I;
		float iridescenceIOR = mix( outsideIOR, eta2, smoothstep( 0.0, 0.03, thinFilmThickness ) );
		float sinTheta2Sq = pow2( outsideIOR / iridescenceIOR ) * ( 1.0 - pow2( cosTheta1 ) );
		float cosTheta2Sq = 1.0 - sinTheta2Sq;
		if ( cosTheta2Sq < 0.0 ) {
			return vec3( 1.0 );
		}
		float cosTheta2 = sqrt( cosTheta2Sq );
		float R0 = IorToFresnel0( iridescenceIOR, outsideIOR );
		float R12 = F_Schlick( R0, 1.0, cosTheta1 );
		float T121 = 1.0 - R12;
		float phi12 = 0.0;
		if ( iridescenceIOR < outsideIOR ) phi12 = PI;
		float phi21 = PI - phi12;
		vec3 baseIOR = Fresnel0ToIor( clamp( baseF0, 0.0, 0.9999 ) );		vec3 R1 = IorToFresnel0( baseIOR, iridescenceIOR );
		vec3 R23 = F_Schlick( R1, 1.0, cosTheta2 );
		vec3 phi23 = vec3( 0.0 );
		if ( baseIOR[ 0 ] < iridescenceIOR ) phi23[ 0 ] = PI;
		if ( baseIOR[ 1 ] < iridescenceIOR ) phi23[ 1 ] = PI;
		if ( baseIOR[ 2 ] < iridescenceIOR ) phi23[ 2 ] = PI;
		float OPD = 2.0 * iridescenceIOR * thinFilmThickness * cosTheta2;
		vec3 phi = vec3( phi21 ) + phi23;
		vec3 R123 = clamp( R12 * R23, 1e-5, 0.9999 );
		vec3 r123 = sqrt( R123 );
		vec3 Rs = pow2( T121 ) * R23 / ( vec3( 1.0 ) - R123 );
		vec3 C0 = R12 + Rs;
		I = C0;
		vec3 Cm = Rs - T121;
		for ( int m = 1; m <= 2; ++ m ) {
			Cm *= r123;
			vec3 Sm = 2.0 * evalSensitivity( float( m ) * OPD, float( m ) * phi );
			I += Cm * Sm;
		}
		return max( I, vec3( 0.0 ) );
	}
#endif`,rl=`#ifdef USE_BUMPMAP
	uniform sampler2D bumpMap;
	uniform float bumpScale;
	vec2 dHdxy_fwd() {
		vec2 dSTdx = dFdx( vBumpMapUv );
		vec2 dSTdy = dFdy( vBumpMapUv );
		float Hll = bumpScale * texture2D( bumpMap, vBumpMapUv ).x;
		float dBx = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdx ).x - Hll;
		float dBy = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdy ).x - Hll;
		return vec2( dBx, dBy );
	}
	vec3 perturbNormalArb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {
		vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );
		vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );
		vec3 vN = surf_norm;
		vec3 R1 = cross( vSigmaY, vN );
		vec3 R2 = cross( vN, vSigmaX );
		float fDet = dot( vSigmaX, R1 ) * faceDirection;
		vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
		return normalize( abs( fDet ) * surf_norm - vGrad );
	}
#endif`,ol=`#if NUM_CLIPPING_PLANES > 0
	vec4 plane;
	#ifdef ALPHA_TO_COVERAGE
		float distanceToPlane, distanceGradient;
		float clipOpacity = 1.0;
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
			distanceGradient = fwidth( distanceToPlane ) / 2.0;
			clipOpacity *= smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			if ( clipOpacity == 0.0 ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			float unionClipOpacity = 1.0;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
				distanceGradient = fwidth( distanceToPlane ) / 2.0;
				unionClipOpacity *= 1.0 - smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			}
			#pragma unroll_loop_end
			clipOpacity *= 1.0 - unionClipOpacity;
		#endif
		diffuseColor.a *= clipOpacity;
		if ( diffuseColor.a == 0.0 ) discard;
	#else
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			if ( dot( vClipPosition, plane.xyz ) > plane.w ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			bool clipped = true;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				clipped = ( dot( vClipPosition, plane.xyz ) > plane.w ) && clipped;
			}
			#pragma unroll_loop_end
			if ( clipped ) discard;
		#endif
	#endif
#endif`,sl=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,ll=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,cl=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,fl=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#endif`,dl=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#endif`,ul=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	varying vec4 vColor;
#endif`,hl=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	vColor = vec4( 1.0 );
#endif
#ifdef USE_COLOR_ALPHA
	vColor *= color;
#elif defined( USE_COLOR )
	vColor.rgb *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.rgb *= instanceColor.rgb;
#endif
#ifdef USE_BATCHING_COLOR
	vColor *= getBatchingColor( getIndirectIndex( gl_DrawID ) );
#endif`,pl=`#define PI 3.141592653589793
#define PI2 6.283185307179586
#define PI_HALF 1.5707963267948966
#define RECIPROCAL_PI 0.3183098861837907
#define RECIPROCAL_PI2 0.15915494309189535
#define EPSILON 1e-6
#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
#define whiteComplement( a ) ( 1.0 - saturate( a ) )
float pow2( const in float x ) { return x*x; }
vec3 pow2( const in vec3 x ) { return x*x; }
float pow3( const in float x ) { return x*x*x; }
float pow4( const in float x ) { float x2 = x*x; return x2*x2; }
float max3( const in vec3 v ) { return max( max( v.x, v.y ), v.z ); }
float average( const in vec3 v ) { return dot( v, vec3( 0.3333333 ) ); }
highp float rand( const in vec2 uv ) {
	const highp float a = 12.9898, b = 78.233, c = 43758.5453;
	highp float dt = dot( uv.xy, vec2( a,b ) ), sn = mod( dt, PI );
	return fract( sin( sn ) * c );
}
#ifdef HIGH_PRECISION
	float precisionSafeLength( vec3 v ) { return length( v ); }
#else
	float precisionSafeLength( vec3 v ) {
		float maxComponent = max3( abs( v ) );
		return length( v / maxComponent ) * maxComponent;
	}
#endif
struct IncidentLight {
	vec3 color;
	vec3 direction;
	bool visible;
};
struct ReflectedLight {
	vec3 directDiffuse;
	vec3 directSpecular;
	vec3 indirectDiffuse;
	vec3 indirectSpecular;
};
#ifdef USE_ALPHAHASH
	varying vec3 vPosition;
#endif
vec3 transformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );
}
#define inverseTransformDirection transformDirectionByInverseViewMatrix
vec3 transformNormalByInverseViewMatrix( in vec3 normal, in mat4 viewMatrix ) {
	return normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz );
}
vec3 transformDirectionByInverseViewMatrix( in vec3 dir, in mat4 viewMatrix ) {
	return normalize( ( vec4( dir, 0.0 ) * viewMatrix ).xyz );
}
bool isPerspectiveMatrix( mat4 m ) {
	return m[ 2 ][ 3 ] == - 1.0;
}
vec2 equirectUv( in vec3 dir ) {
	float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;
	float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;
	return vec2( u, v );
}
vec3 BRDF_Lambert( const in vec3 diffuseColor ) {
	return RECIPROCAL_PI * diffuseColor;
}
vec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
}
float F_Schlick( const in float f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
} // validated`,ml=`#ifdef ENVMAP_TYPE_CUBE_UV
	#define cubeUV_minMipLevel 4.0
	#define cubeUV_minTileSize 16.0
	float getFace( vec3 direction ) {
		vec3 absDirection = abs( direction );
		float face = - 1.0;
		if ( absDirection.x > absDirection.z ) {
			if ( absDirection.x > absDirection.y )
				face = direction.x > 0.0 ? 0.0 : 3.0;
			else
				face = direction.y > 0.0 ? 1.0 : 4.0;
		} else {
			if ( absDirection.z > absDirection.y )
				face = direction.z > 0.0 ? 2.0 : 5.0;
			else
				face = direction.y > 0.0 ? 1.0 : 4.0;
		}
		return face;
	}
	vec2 getUV( vec3 direction, float face ) {
		vec2 uv;
		if ( face == 0.0 ) {
			uv = vec2( direction.z, direction.y ) / abs( direction.x );
		} else if ( face == 1.0 ) {
			uv = vec2( - direction.x, - direction.z ) / abs( direction.y );
		} else if ( face == 2.0 ) {
			uv = vec2( - direction.x, direction.y ) / abs( direction.z );
		} else if ( face == 3.0 ) {
			uv = vec2( - direction.z, direction.y ) / abs( direction.x );
		} else if ( face == 4.0 ) {
			uv = vec2( - direction.x, direction.z ) / abs( direction.y );
		} else {
			uv = vec2( direction.x, direction.y ) / abs( direction.z );
		}
		return 0.5 * ( uv + 1.0 );
	}
	vec3 bilinearCubeUV( sampler2D envMap, vec3 direction, float mipInt ) {
		float face = getFace( direction );
		float filterInt = max( cubeUV_minMipLevel - mipInt, 0.0 );
		mipInt = max( mipInt, cubeUV_minMipLevel );
		float faceSize = exp2( mipInt );
		highp vec2 uv = getUV( direction, face ) * ( faceSize - 2.0 ) + 1.0;
		if ( face > 2.0 ) {
			uv.y += faceSize;
			face -= 3.0;
		}
		uv.x += face * faceSize;
		uv.x += filterInt * 3.0 * cubeUV_minTileSize;
		uv.y += 4.0 * ( exp2( CUBEUV_MAX_MIP ) - faceSize );
		uv.x *= CUBEUV_TEXEL_WIDTH;
		uv.y *= CUBEUV_TEXEL_HEIGHT;
		#ifdef texture2DGradEXT
			return texture2DGradEXT( envMap, uv, vec2( 0.0 ), vec2( 0.0 ) ).rgb;
		#else
			return texture2D( envMap, uv ).rgb;
		#endif
	}
	#define cubeUV_r0 1.0
	#define cubeUV_m0 - 2.0
	#define cubeUV_r1 0.8
	#define cubeUV_m1 - 1.0
	#define cubeUV_r4 0.4
	#define cubeUV_m4 2.0
	#define cubeUV_r5 0.305
	#define cubeUV_m5 3.0
	#define cubeUV_r6 0.21
	#define cubeUV_m6 4.0
	float roughnessToMip( float roughness ) {
		float mip = 0.0;
		if ( roughness >= cubeUV_r1 ) {
			mip = ( cubeUV_r0 - roughness ) * ( cubeUV_m1 - cubeUV_m0 ) / ( cubeUV_r0 - cubeUV_r1 ) + cubeUV_m0;
		} else if ( roughness >= cubeUV_r4 ) {
			mip = ( cubeUV_r1 - roughness ) * ( cubeUV_m4 - cubeUV_m1 ) / ( cubeUV_r1 - cubeUV_r4 ) + cubeUV_m1;
		} else if ( roughness >= cubeUV_r5 ) {
			mip = ( cubeUV_r4 - roughness ) * ( cubeUV_m5 - cubeUV_m4 ) / ( cubeUV_r4 - cubeUV_r5 ) + cubeUV_m4;
		} else if ( roughness >= cubeUV_r6 ) {
			mip = ( cubeUV_r5 - roughness ) * ( cubeUV_m6 - cubeUV_m5 ) / ( cubeUV_r5 - cubeUV_r6 ) + cubeUV_m5;
		} else {
			mip = - 2.0 * log2( 1.16 * roughness );		}
		return mip;
	}
	vec4 textureCubeUV( sampler2D envMap, vec3 sampleDir, float roughness ) {
		float mip = clamp( roughnessToMip( roughness ), cubeUV_m0, CUBEUV_MAX_MIP );
		float mipF = fract( mip );
		float mipInt = floor( mip );
		vec3 color0 = bilinearCubeUV( envMap, sampleDir, mipInt );
		if ( mipF == 0.0 ) {
			return vec4( color0, 1.0 );
		} else {
			vec3 color1 = bilinearCubeUV( envMap, sampleDir, mipInt + 1.0 );
			return vec4( mix( color0, color1, mipF ), 1.0 );
		}
	}
#endif`,_l=`vec3 transformedNormal = objectNormal;
#ifdef USE_TANGENT
	vec3 transformedTangent = objectTangent;
#endif
#ifdef USE_BATCHING
	mat3 bm = mat3( batchingMatrix );
	transformedNormal /= vec3( dot( bm[ 0 ], bm[ 0 ] ), dot( bm[ 1 ], bm[ 1 ] ), dot( bm[ 2 ], bm[ 2 ] ) );
	transformedNormal = bm * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = bm * transformedTangent;
	#endif
#endif
#ifdef USE_INSTANCING
	mat3 im = mat3( instanceMatrix );
	transformedNormal /= vec3( dot( im[ 0 ], im[ 0 ] ), dot( im[ 1 ], im[ 1 ] ), dot( im[ 2 ], im[ 2 ] ) );
	transformedNormal = im * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = im * transformedTangent;
	#endif
#endif
transformedNormal = normalMatrix * transformedNormal;
#ifdef FLIP_SIDED
	transformedNormal = - transformedNormal;
#endif
#ifdef USE_TANGENT
	transformedTangent = ( modelViewMatrix * vec4( transformedTangent, 0.0 ) ).xyz;
#endif`,gl=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,vl=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,Sl=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	#ifdef DECODE_VIDEO_TEXTURE_EMISSIVE
		emissiveColor = sRGBTransferEOTF( emissiveColor );
	#endif
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,El=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,Ml="gl_FragColor = linearToOutputTexel( gl_FragColor );",xl=`vec4 LinearTransferOETF( in vec4 value ) {
	return value;
}
vec4 sRGBTransferEOTF( in vec4 value ) {
	return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );
}
vec4 sRGBTransferOETF( in vec4 value ) {
	return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );
}`,Tl=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vec3 cameraToFrag;
		if ( isOrthographic ) {
			cameraToFrag = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToFrag = normalize( vWorldPosition - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vec3 reflectVec = reflect( cameraToFrag, worldNormal );
		#else
			vec3 reflectVec = refract( cameraToFrag, worldNormal, refractionRatio );
		#endif
	#else
		vec3 reflectVec = vReflect;
	#endif
	#ifdef ENVMAP_TYPE_CUBE
		vec4 envColor = textureCube( envMap, envMapRotation * reflectVec );
		#ifdef ENVMAP_BLENDING_MULTIPLY
			outgoingLight = mix( outgoingLight, outgoingLight * envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_MIX )
			outgoingLight = mix( outgoingLight, envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_ADD )
			outgoingLight += envColor.xyz * specularStrength * reflectivity;
		#endif
	#endif
#endif`,bl=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform mat3 envMapRotation;
	#ifdef ENVMAP_TYPE_CUBE
		uniform samplerCube envMap;
	#else
		uniform sampler2D envMap;
	#endif
#endif`,Al=`#ifdef USE_ENVMAP
	uniform float reflectivity;
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		varying vec3 vWorldPosition;
		uniform float refractionRatio;
	#else
		varying vec3 vReflect;
	#endif
#endif`,Rl=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,Cl=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vWorldPosition = worldPosition.xyz;
	#else
		vec3 cameraToVertex;
		if ( isOrthographic ) {
			cameraToVertex = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToVertex = normalize( worldPosition.xyz - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vReflect = reflect( cameraToVertex, worldNormal );
		#else
			vReflect = refract( cameraToVertex, worldNormal, refractionRatio );
		#endif
	#endif
#endif`,Pl=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,wl=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,Ll=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,Dl=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,Ul=`#ifdef USE_GRADIENTMAP
	uniform sampler2D gradientMap;
#endif
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
	float dotNL = dot( normal, lightDirection );
	vec2 coord = vec2( dotNL * 0.5 + 0.5, 0.0 );
	#ifdef USE_GRADIENTMAP
		return vec3( texture2D( gradientMap, coord ).r );
	#else
		vec2 fw = fwidth( coord ) * 0.5;
		return mix( vec3( 0.7 ), vec3( 1.0 ), smoothstep( 0.7 - fw.x, 0.7 + fw.x, coord.x ) );
	#endif
}`,yl=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,Il=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,Nl=`varying vec3 vViewPosition;
struct LambertMaterial {
	vec3 diffuseColor;
	float specularStrength;
};
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Lambert
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,Ol=`uniform bool receiveShadow;
uniform vec3 ambientLightColor;
#if defined( USE_LIGHT_PROBES )
	uniform vec3 lightProbe[ 9 ];
#endif
vec3 shGetIrradianceAt( in vec3 normal, in vec3 shCoefficients[ 9 ] ) {
	float x = normal.x, y = normal.y, z = normal.z;
	vec3 result = shCoefficients[ 0 ] * 0.886227;
	result += shCoefficients[ 1 ] * 2.0 * 0.511664 * y;
	result += shCoefficients[ 2 ] * 2.0 * 0.511664 * z;
	result += shCoefficients[ 3 ] * 2.0 * 0.511664 * x;
	result += shCoefficients[ 4 ] * 2.0 * 0.429043 * x * y;
	result += shCoefficients[ 5 ] * 2.0 * 0.429043 * y * z;
	result += shCoefficients[ 6 ] * ( 0.743125 * z * z - 0.247708 );
	result += shCoefficients[ 7 ] * 2.0 * 0.429043 * x * z;
	result += shCoefficients[ 8 ] * 0.429043 * ( x * x - y * y );
	return result;
}
vec3 getLightProbeIrradiance( const in vec3 lightProbe[ 9 ], const in vec3 normal ) {
	vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
	vec3 irradiance = shGetIrradianceAt( worldNormal, lightProbe );
	return irradiance;
}
vec3 getAmbientLightIrradiance( const in vec3 ambientLightColor ) {
	vec3 irradiance = ambientLightColor;
	return irradiance;
}
float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );
	if ( cutoffDistance > 0.0 ) {
		distanceFalloff *= pow2( saturate( 1.0 - pow4( lightDistance / cutoffDistance ) ) );
	}
	return distanceFalloff;
}
float getSpotAttenuation( const in float coneCosine, const in float penumbraCosine, const in float angleCosine ) {
	return smoothstep( coneCosine, penumbraCosine, angleCosine );
}
#if NUM_SUN_LIGHTS > 0
	struct SunLight {
		vec3 direction;
		vec3 color;
	};
	uniform SunLight sunLights[ NUM_SUN_LIGHTS ];
	void getSunLightInfo( const in SunLight sunLight, out IncidentLight light ) {
		light.color = sunLight.color;
		light.direction = sunLight.direction;
		light.visible = true;
	}
#endif
#if NUM_DIR_LIGHTS > 0
	struct DirectionalLight {
		vec3 direction;
		vec3 color;
	};
	uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
	void getDirectionalLightInfo( const in DirectionalLight directionalLight, out IncidentLight light ) {
		light.color = directionalLight.color;
		light.direction = directionalLight.direction;
		light.visible = true;
	}
#endif
#if NUM_POINT_LIGHTS > 0
	struct PointLight {
		vec3 position;
		vec3 color;
		float distance;
		float decay;
	};
	uniform PointLight pointLights[ NUM_POINT_LIGHTS ];
	void getPointLightInfo( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = pointLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float lightDistance = length( lVector );
		light.color = pointLight.color;
		light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );
		light.visible = ( light.color != vec3( 0.0 ) );
	}
#endif
#if NUM_SPOT_LIGHTS > 0
	struct SpotLight {
		vec3 position;
		vec3 direction;
		vec3 color;
		float distance;
		float decay;
		float coneCos;
		float penumbraCos;
	};
	uniform SpotLight spotLights[ NUM_SPOT_LIGHTS ];
	void getSpotLightInfo( const in SpotLight spotLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = spotLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float angleCos = dot( light.direction, spotLight.direction );
		float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );
		if ( spotAttenuation > 0.0 ) {
			float lightDistance = length( lVector );
			light.color = spotLight.color * spotAttenuation;
			light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );
			light.visible = ( light.color != vec3( 0.0 ) );
		} else {
			light.color = vec3( 0.0 );
			light.visible = false;
		}
	}
#endif
#if NUM_RECT_AREA_LIGHTS > 0
	struct RectAreaLight {
		vec3 color;
		vec3 position;
		vec3 halfWidth;
		vec3 halfHeight;
	};
	uniform sampler2D ltc_1;	uniform sampler2D ltc_2;
	uniform RectAreaLight rectAreaLights[ NUM_RECT_AREA_LIGHTS ];
#endif
#if NUM_HEMI_LIGHTS > 0
	struct HemisphereLight {
		vec3 direction;
		vec3 skyColor;
		vec3 groundColor;
	};
	uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];
	vec3 getHemisphereLightIrradiance( const in HemisphereLight hemiLight, const in vec3 normal ) {
		float dotNL = dot( normal, hemiLight.direction );
		float hemiDiffuseWeight = 0.5 * dotNL + 0.5;
		vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );
		return irradiance;
	}
#endif
#include <lightprobes_pars_fragment>`,Fl=`#ifdef USE_ENVMAP
	vec3 getIBLIrradiance( const in vec3 normal ) {
		#ifdef ENVMAP_TYPE_CUBE_UV
			vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
			vec4 envMapColor = textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 );
			return PI * envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	vec3 getIBLRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
		#ifdef ENVMAP_TYPE_CUBE_UV
			vec3 reflectVec = reflect( - viewDir, normal );
			reflectVec = normalize( mix( reflectVec, normal, pow4( roughness ) ) );
			reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );
			vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );
			return envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	#ifdef USE_RETROREFLECTION
		vec3 getIBLRetroRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
			#ifdef ENVMAP_TYPE_CUBE_UV
				vec3 retroVec = normalize( mix( viewDir, normal, pow4( roughness ) ) );
				retroVec = transformDirectionByInverseViewMatrix( retroVec, viewMatrix );
				vec4 envMapColor = textureCubeUV( envMap, envMapRotation * retroVec, roughness );
				return envMapColor.rgb * envMapIntensity;
			#else
				return vec3( 0.0 );
			#endif
		}
	#endif
	#ifdef USE_ANISOTROPY
		vec3 getIBLAnisotropyRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
			#ifdef ENVMAP_TYPE_CUBE_UV
				vec3 bentNormal = cross( bitangent, viewDir );
				bentNormal = normalize( cross( bentNormal, bitangent ) );
				bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
				return getIBLRadiance( viewDir, bentNormal, roughness );
			#else
				return vec3( 0.0 );
			#endif
		}
		#ifdef USE_RETROREFLECTION
			vec3 getIBLAnisotropyRetroRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
				#ifdef ENVMAP_TYPE_CUBE_UV
					vec3 bentNormal = cross( bitangent, viewDir );
					bentNormal = normalize( cross( bentNormal, bitangent ) );
					bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
					return getIBLRetroRadiance( viewDir, bentNormal, roughness );
				#else
					return vec3( 0.0 );
				#endif
			}
		#endif
	#endif
#endif`,Bl=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,Hl=`varying vec3 vViewPosition;
struct ToonMaterial {
	vec3 diffuseColor;
};
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Toon
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,Gl=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,Vl=`varying vec3 vViewPosition;
struct BlinnPhongMaterial {
	vec3 diffuseColor;
	vec3 specularColor;
	float specularShininess;
	float specularStrength;
};
void RE_Direct_BlinnPhong( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	reflectedLight.directSpecular += irradiance * BRDF_BlinnPhong( directLight.direction, geometryViewDir, geometryNormal, material.specularColor, material.specularShininess ) * material.specularStrength;
}
void RE_IndirectDiffuse_BlinnPhong( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_BlinnPhong
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,kl=`PhysicalMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.diffuseContribution = diffuseColor.rgb * ( 1.0 - metalnessFactor );
material.metalness = metalnessFactor;
vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
float geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );
material.roughness = max( roughnessFactor, 0.0525 );material.roughness += geometryRoughness;
material.roughness = min( material.roughness, 1.0 );
#ifdef IOR
	material.ior = ior;
	#ifdef USE_SPECULAR
		float specularIntensityFactor = specularIntensity;
		vec3 specularColorFactor = specularColor;
		#ifdef USE_SPECULAR_COLORMAP
			specularColorFactor *= texture2D( specularColorMap, vSpecularColorMapUv ).rgb;
		#endif
		#ifdef USE_SPECULAR_INTENSITYMAP
			specularIntensityFactor *= texture2D( specularIntensityMap, vSpecularIntensityMapUv ).a;
		#endif
		material.specularF90 = mix( specularIntensityFactor, 1.0, metalnessFactor );
	#else
		float specularIntensityFactor = 1.0;
		vec3 specularColorFactor = vec3( 1.0 );
		material.specularF90 = 1.0;
	#endif
	material.specularColor = min( pow2( ( material.ior - 1.0 ) / ( material.ior + 1.0 ) ) * specularColorFactor, vec3( 1.0 ) ) * specularIntensityFactor;
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
#else
	material.specularColor = vec3( 0.04 );
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
	material.specularF90 = 1.0;
#endif
#ifdef USE_CLEARCOAT
	material.clearcoat = clearcoat;
	material.clearcoatRoughness = clearcoatRoughness;
	material.clearcoatF0 = vec3( 0.04 );
	material.clearcoatF90 = 1.0;
	#ifdef USE_CLEARCOATMAP
		material.clearcoat *= texture2D( clearcoatMap, vClearcoatMapUv ).x;
	#endif
	#ifdef USE_CLEARCOAT_ROUGHNESSMAP
		material.clearcoatRoughness *= texture2D( clearcoatRoughnessMap, vClearcoatRoughnessMapUv ).y;
	#endif
	material.clearcoat = saturate( material.clearcoat );	material.clearcoatRoughness = max( material.clearcoatRoughness, 0.0525 );
	material.clearcoatRoughness += geometryRoughness;
	material.clearcoatRoughness = min( material.clearcoatRoughness, 1.0 );
#endif
#ifdef USE_DISPERSION
	material.dispersion = dispersion;
#endif
#ifdef USE_RETROREFLECTION
	material.retroreflectivity = retroreflectivity;
#endif
#ifdef USE_IRIDESCENCE
	material.iridescence = iridescence;
	material.iridescenceIOR = iridescenceIOR;
	#ifdef USE_IRIDESCENCEMAP
		material.iridescence *= texture2D( iridescenceMap, vIridescenceMapUv ).r;
	#endif
	#ifdef USE_IRIDESCENCE_THICKNESSMAP
		material.iridescenceThickness = (iridescenceThicknessMaximum - iridescenceThicknessMinimum) * texture2D( iridescenceThicknessMap, vIridescenceThicknessMapUv ).g + iridescenceThicknessMinimum;
	#else
		material.iridescenceThickness = iridescenceThicknessMaximum;
	#endif
#endif
#ifdef USE_SHEEN
	material.sheenColor = sheenColor;
	#ifdef USE_SHEEN_COLORMAP
		material.sheenColor *= texture2D( sheenColorMap, vSheenColorMapUv ).rgb;
	#endif
	material.sheenRoughness = clamp( sheenRoughness, 0.0001, 1.0 );
	#ifdef USE_SHEEN_ROUGHNESSMAP
		material.sheenRoughness *= texture2D( sheenRoughnessMap, vSheenRoughnessMapUv ).a;
	#endif
#endif
#ifdef USE_ANISOTROPY
	#ifdef USE_ANISOTROPYMAP
		mat2 anisotropyMat = mat2( anisotropyVector.x, anisotropyVector.y, - anisotropyVector.y, anisotropyVector.x );
		vec3 anisotropyPolar = texture2D( anisotropyMap, vAnisotropyMapUv ).rgb;
		vec2 anisotropyV = anisotropyMat * normalize( 2.0 * anisotropyPolar.rg - vec2( 1.0 ) ) * anisotropyPolar.b;
	#else
		vec2 anisotropyV = anisotropyVector;
	#endif
	material.anisotropy = length( anisotropyV );
	if( material.anisotropy == 0.0 ) {
		anisotropyV = vec2( 1.0, 0.0 );
	} else {
		anisotropyV /= material.anisotropy;
		material.anisotropy = saturate( material.anisotropy );
	}
	material.alphaT = mix( pow2( material.roughness ), 1.0, pow2( material.anisotropy ) );
	material.anisotropyT = tbn[ 0 ] * anisotropyV.x + tbn[ 1 ] * anisotropyV.y;
	material.anisotropyB = tbn[ 1 ] * anisotropyV.x - tbn[ 0 ] * anisotropyV.y;
#endif`,zl=`uniform sampler2D dfgLUT;
struct PhysicalMaterial {
	vec3 diffuseColor;
	vec3 diffuseContribution;
	vec3 specularColor;
	vec3 specularColorBlended;
	float roughness;
	float metalness;
	float specularF90;
	float dispersion;
	vec2 dfg;
	vec3 multiScatteringCompensation;
	#ifdef USE_RETROREFLECTION
		float retroreflectivity;
	#endif
	#ifdef USE_CLEARCOAT
		float clearcoat;
		float clearcoatRoughness;
		vec3 clearcoatF0;
		float clearcoatF90;
	#endif
	#ifdef USE_IRIDESCENCE
		float iridescence;
		float iridescenceIOR;
		float iridescenceThickness;
		vec3 iridescenceFresnel;
		vec3 iridescenceF0Dielectric;
		vec3 iridescenceF0Metallic;
	#endif
	#ifdef USE_SHEEN
		vec3 sheenColor;
		float sheenRoughness;
	#endif
	#ifdef IOR
		float ior;
	#endif
	#ifdef USE_TRANSMISSION
		float transmission;
		float transmissionAlpha;
		float thickness;
		float attenuationDistance;
		vec3 attenuationColor;
	#endif
	#ifdef USE_ANISOTROPY
		float anisotropy;
		float alphaT;
		vec3 anisotropyT;
		vec3 anisotropyB;
	#endif
};
vec3 clearcoatSpecularDirect = vec3( 0.0 );
vec3 clearcoatSpecularIndirect = vec3( 0.0 );
vec3 sheenSpecularDirect = vec3( 0.0 );
vec3 sheenSpecularIndirect = vec3(0.0 );
vec3 Schlick_to_F0( const in vec3 f, const in float f90, const in float dotVH ) {
    float x = clamp( 1.0 - dotVH, 0.0, 1.0 );
    float x2 = x * x;
    float x5 = clamp( x * x2 * x2, 0.0, 0.9999 );
    return ( f - vec3( f90 ) * x5 ) / ( 1.0 - x5 );
}
float V_GGX_SmithCorrelated( const in float alpha, const in float dotNL, const in float dotNV ) {
	float a2 = pow2( alpha );
	float gv = dotNL * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNV ) );
	float gl = dotNV * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNL ) );
	return 0.5 / max( gv + gl, EPSILON );
}
float D_GGX( const in float alpha, const in float dotNH ) {
	float a2 = pow2( alpha );
	float denom = pow2( dotNH ) * ( a2 - 1.0 ) + 1.0;
	return RECIPROCAL_PI * a2 / pow2( denom );
}
#ifdef USE_ANISOTROPY
	float V_GGX_SmithCorrelated_Anisotropic( const in float alphaT, const in float alphaB, const in float dotTV, const in float dotBV, const in float dotTL, const in float dotBL, const in float dotNV, const in float dotNL ) {
		float gv = dotNL * length( vec3( alphaT * dotTV, alphaB * dotBV, dotNV ) );
		float gl = dotNV * length( vec3( alphaT * dotTL, alphaB * dotBL, dotNL ) );
		return 0.5 / max( gv + gl, EPSILON );
	}
	float D_GGX_Anisotropic( const in float alphaT, const in float alphaB, const in float dotNH, const in float dotTH, const in float dotBH ) {
		float a2 = alphaT * alphaB;
		highp vec3 v = vec3( alphaB * dotTH, alphaT * dotBH, a2 * dotNH );
		highp float v2 = dot( v, v );
		float w2 = a2 / v2;
		return RECIPROCAL_PI * a2 * pow2 ( w2 );
	}
#endif
#ifdef USE_CLEARCOAT
	vec3 BRDF_GGX_Clearcoat( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material) {
		vec3 f0 = material.clearcoatF0;
		float f90 = material.clearcoatF90;
		float roughness = material.clearcoatRoughness;
		float alpha = pow2( roughness );
		vec3 halfDir = normalize( lightDir + viewDir );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float dotNH = saturate( dot( normal, halfDir ) );
		float dotVH = saturate( dot( viewDir, halfDir ) );
		vec3 F = F_Schlick( f0, f90, dotVH );
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
		return F * ( V * D );
	}
#endif
vec3 BRDF_GGX( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material ) {
	vec3 f0 = material.specularColorBlended;
	float f90 = material.specularF90;
	float roughness = material.roughness;
	float alpha = pow2( roughness );
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( f0, f90, dotVH );
	#ifdef USE_IRIDESCENCE
		F = mix( F, material.iridescenceFresnel, material.iridescence );
	#endif
	#ifdef USE_ANISOTROPY
		float dotTL = dot( material.anisotropyT, lightDir );
		float dotTV = dot( material.anisotropyT, viewDir );
		float dotTH = dot( material.anisotropyT, halfDir );
		float dotBL = dot( material.anisotropyB, lightDir );
		float dotBV = dot( material.anisotropyB, viewDir );
		float dotBH = dot( material.anisotropyB, halfDir );
		float V = V_GGX_SmithCorrelated_Anisotropic( material.alphaT, alpha, dotTV, dotBV, dotTL, dotBL, dotNV, dotNL );
		float D = D_GGX_Anisotropic( material.alphaT, alpha, dotNH, dotTH, dotBH );
	#else
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
	#endif
	return F * ( V * D );
}
vec2 LTC_Uv( const in vec3 N, const in vec3 V, const in float roughness ) {
	const float LUT_SIZE = 64.0;
	const float LUT_SCALE = ( LUT_SIZE - 1.0 ) / LUT_SIZE;
	const float LUT_BIAS = 0.5 / LUT_SIZE;
	float dotNV = saturate( dot( N, V ) );
	vec2 uv = vec2( roughness, sqrt( 1.0 - dotNV ) );
	uv = uv * LUT_SCALE + LUT_BIAS;
	return uv;
}
float LTC_ClippedSphereFormFactor( const in vec3 f ) {
	float l = length( f );
	return max( ( l * l + f.z ) / ( l + 1.0 ), 0.0 );
}
vec3 LTC_EdgeVectorFormFactor( const in vec3 v1, const in vec3 v2 ) {
	float x = dot( v1, v2 );
	float y = abs( x );
	float a = 0.8543985 + ( 0.4965155 + 0.0145206 * y ) * y;
	float b = 3.4175940 + ( 4.1616724 + y ) * y;
	float v = a / b;
	float theta_sintheta = ( x > 0.0 ) ? v : 0.5 * inversesqrt( max( 1.0 - x * x, 1e-7 ) ) - v;
	return cross( v1, v2 ) * theta_sintheta;
}
vec3 LTC_Evaluate( const in vec3 N, const in vec3 V, const in vec3 P, const in mat3 mInv, const in vec3 rectCoords[ 4 ] ) {
	vec3 v1 = rectCoords[ 1 ] - rectCoords[ 0 ];
	vec3 v2 = rectCoords[ 3 ] - rectCoords[ 0 ];
	vec3 lightNormal = cross( v1, v2 );
	if( dot( lightNormal, P - rectCoords[ 0 ] ) < 0.0 ) return vec3( 0.0 );
	vec3 T1, T2;
	T1 = normalize( V - N * dot( V, N ) );
	T2 = - cross( N, T1 );
	mat3 mat = mInv * transpose( mat3( T1, T2, N ) );
	vec3 coords[ 4 ];
	coords[ 0 ] = mat * ( rectCoords[ 0 ] - P );
	coords[ 1 ] = mat * ( rectCoords[ 1 ] - P );
	coords[ 2 ] = mat * ( rectCoords[ 2 ] - P );
	coords[ 3 ] = mat * ( rectCoords[ 3 ] - P );
	coords[ 0 ] = normalize( coords[ 0 ] );
	coords[ 1 ] = normalize( coords[ 1 ] );
	coords[ 2 ] = normalize( coords[ 2 ] );
	coords[ 3 ] = normalize( coords[ 3 ] );
	vec3 vectorFormFactor = vec3( 0.0 );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 0 ], coords[ 1 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 1 ], coords[ 2 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 2 ], coords[ 3 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 3 ], coords[ 0 ] );
	float result = LTC_ClippedSphereFormFactor( vectorFormFactor );
	return vec3( result );
}
#if defined( USE_SHEEN )
float D_Charlie( float roughness, float dotNH ) {
	float alpha = pow2( roughness );
	float invAlpha = 1.0 / alpha;
	float cos2h = dotNH * dotNH;
	float sin2h = max( 1.0 - cos2h, 0.0078125 );
	return ( 2.0 + invAlpha ) * pow( sin2h, invAlpha * 0.5 ) / ( 2.0 * PI );
}
float V_Neubelt( float dotNV, float dotNL ) {
	return saturate( 1.0 / ( 4.0 * ( dotNL + dotNV - dotNL * dotNV ) ) );
}
vec3 BRDF_Sheen( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, vec3 sheenColor, const in float sheenRoughness ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float D = D_Charlie( sheenRoughness, dotNH );
	float V = V_Neubelt( dotNV, dotNL );
	return sheenColor * ( D * V );
}
#endif
float IBLSheenBRDF( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	float r2 = roughness * roughness;
	float rInv = 1.0 / ( roughness + 0.1 );
	float a = -1.9362 + 1.0678 * roughness + 0.4573 * r2 - 0.8469 * rInv;
	float b = -0.6014 + 0.5538 * roughness - 0.4670 * r2 - 0.1255 * rInv;
	float DG = exp( a * dotNV + b );
	return saturate( DG );
}
vec3 EnvironmentBRDF( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	vec2 fab = texture2D( dfgLUT, vec2( roughness, dotNV ) ).rg;
	return specularColor * fab.x + specularF90 * fab.y;
}
#ifdef USE_IRIDESCENCE
void computeMultiscatteringIridescence( const in vec2 fab, const in vec3 specularColor, const in float specularF90, const in float iridescence, const in vec3 iridescenceF0, inout vec3 singleScatter, inout vec3 multiScatter ) {
#else
void computeMultiscattering( const in vec2 fab, const in vec3 specularColor, const in float specularF90, inout vec3 singleScatter, inout vec3 multiScatter ) {
#endif
	#ifdef USE_IRIDESCENCE
		vec3 Fr = mix( specularColor, iridescenceF0, iridescence );
	#else
		vec3 Fr = specularColor;
	#endif
	vec3 FssEss = Fr * fab.x + specularF90 * fab.y;
	float Ess = fab.x + fab.y;
	float Ems = 1.0 - Ess;
	vec3 Favg = Fr + ( 1.0 - Fr ) * 0.047619;	vec3 Fms = FssEss * Favg / ( 1.0 - Ems * Favg );
	singleScatter += FssEss;
	multiScatter += Fms * Ems;
}
#if NUM_RECT_AREA_LIGHTS > 0
	void RE_Direct_RectArea_Physical( const in RectAreaLight rectAreaLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
		vec3 normal = geometryNormal;
		vec3 viewDir = geometryViewDir;
		vec3 position = geometryPosition;
		vec3 lightPos = rectAreaLight.position;
		vec3 halfWidth = rectAreaLight.halfWidth;
		vec3 halfHeight = rectAreaLight.halfHeight;
		vec3 lightColor = rectAreaLight.color;
		float roughness = material.roughness;
		vec3 rectCoords[ 4 ];
		rectCoords[ 0 ] = lightPos + halfWidth - halfHeight;		rectCoords[ 1 ] = lightPos - halfWidth - halfHeight;
		rectCoords[ 2 ] = lightPos - halfWidth + halfHeight;
		rectCoords[ 3 ] = lightPos + halfWidth + halfHeight;
		vec2 uv = LTC_Uv( normal, viewDir, roughness );
		vec4 t1 = texture2D( ltc_1, uv );
		vec4 t2 = texture2D( ltc_2, uv );
		mat3 mInv = mat3(
			vec3( t1.x, 0, t1.y ),
			vec3(    0, 1,    0 ),
			vec3( t1.z, 0, t1.w )
		);
		vec3 fresnel = ( material.specularColorBlended * t2.x + ( material.specularF90 - material.specularColorBlended ) * t2.y );
		reflectedLight.directSpecular += lightColor * fresnel * LTC_Evaluate( normal, viewDir, position, mInv, rectCoords );
		reflectedLight.directDiffuse += lightColor * material.diffuseContribution * LTC_Evaluate( normal, viewDir, position, mat3( 1.0 ), rectCoords );
		#ifdef USE_CLEARCOAT
			vec3 Ncc = geometryClearcoatNormal;
			vec2 uvClearcoat = LTC_Uv( Ncc, viewDir, material.clearcoatRoughness );
			vec4 t1Clearcoat = texture2D( ltc_1, uvClearcoat );
			vec4 t2Clearcoat = texture2D( ltc_2, uvClearcoat );
			mat3 mInvClearcoat = mat3(
				vec3( t1Clearcoat.x, 0, t1Clearcoat.y ),
				vec3(             0, 1,             0 ),
				vec3( t1Clearcoat.z, 0, t1Clearcoat.w )
			);
			vec3 fresnelClearcoat = material.clearcoatF0 * t2Clearcoat.x + ( material.clearcoatF90 - material.clearcoatF0 ) * t2Clearcoat.y;
			clearcoatSpecularDirect += lightColor * fresnelClearcoat * LTC_Evaluate( Ncc, viewDir, position, mInvClearcoat, rectCoords );
		#endif
	}
#endif
void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	#ifdef USE_CLEARCOAT
		float dotNLcc = saturate( dot( geometryClearcoatNormal, directLight.direction ) );
		vec3 ccIrradiance = dotNLcc * directLight.color;
		clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );
	#endif
	#ifdef USE_SHEEN
 
 		sheenSpecularDirect += irradiance * BRDF_Sheen( directLight.direction, geometryViewDir, geometryNormal, material.sheenColor, material.sheenRoughness );
 
 		float sheenAlbedoV = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
 		float sheenAlbedoL = IBLSheenBRDF( geometryNormal, directLight.direction, material.sheenRoughness );
 
 		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * max( sheenAlbedoV, sheenAlbedoL );
 
 		irradiance *= sheenEnergyComp;
 
 	#endif
	vec3 specularBRDF = BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
	#ifdef USE_RETROREFLECTION
		vec3 retroViewDir = reflect( - geometryViewDir, geometryNormal );
		vec3 retroSpecularBRDF = BRDF_GGX( directLight.direction, retroViewDir, geometryNormal, material );
		specularBRDF = mix( specularBRDF, retroSpecularBRDF, saturate( material.retroreflectivity ) );
	#endif
	reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;
	vec3 halfDir = normalize( directLight.direction + geometryViewDir );
	float dotVH = saturate( dot( geometryViewDir, halfDir ) );
	vec3 F = F_Schlick( material.specularColor, material.specularF90, dotVH );
	#ifdef USE_RETROREFLECTION
		vec3 retroHalfDir = normalize( directLight.direction + retroViewDir );
		float dotRetroVH = saturate( dot( retroViewDir, retroHalfDir ) );
		vec3 retroF = F_Schlick( material.specularColor, material.specularF90, dotRetroVH );
		F = mix( F, retroF, saturate( material.retroreflectivity ) );
	#endif
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F );
}
void RE_IndirectDiffuse_Physical( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 singleScattering = vec3( 0.0 );
	vec3 multiScattering = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( material.dfg, material.specularColor, material.specularF90, material.iridescence, material.iridescenceF0Dielectric, singleScattering, multiScattering );
	#else
		computeMultiscattering( material.dfg, material.specularColor, material.specularF90, singleScattering, multiScattering );
	#endif
	vec3 diffuse = irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - singleScattering - multiScattering );
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		sheenSpecularIndirect += irradiance * material.sheenColor * sheenAlbedo * RECIPROCAL_PI;
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		diffuse *= sheenEnergyComp;
	#endif
	reflectedLight.indirectDiffuse += diffuse;
}
void RE_IndirectSpecular_Physical( const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	#ifdef USE_CLEARCOAT
		clearcoatSpecularIndirect += clearcoatRadiance * EnvironmentBRDF( geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness );
	#endif
	#ifdef USE_SHEEN
		sheenSpecularIndirect += irradiance * material.sheenColor * IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness ) * RECIPROCAL_PI;
 	#endif
	vec3 singleScatteringDielectric = vec3( 0.0 );
	vec3 multiScatteringDielectric = vec3( 0.0 );
	vec3 singleScatteringMetallic = vec3( 0.0 );
	vec3 multiScatteringMetallic = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( material.dfg, material.specularColor, material.specularF90, material.iridescence, material.iridescenceF0Dielectric, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscatteringIridescence( material.dfg, material.diffuseColor, material.specularF90, material.iridescence, material.iridescenceF0Metallic, singleScatteringMetallic, multiScatteringMetallic );
	#else
		computeMultiscattering( material.dfg, material.specularColor, material.specularF90, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscattering( material.dfg, material.diffuseColor, material.specularF90, singleScatteringMetallic, multiScatteringMetallic );
	#endif
	vec3 singleScattering = mix( singleScatteringDielectric, singleScatteringMetallic, material.metalness );
	vec3 multiScattering = mix( multiScatteringDielectric, multiScatteringMetallic, material.metalness );
	vec3 totalScatteringDielectric = singleScatteringDielectric + multiScatteringDielectric;
	vec3 diffuse = material.diffuseContribution * ( 1.0 - totalScatteringDielectric );
	vec3 cosineWeightedIrradiance = irradiance * RECIPROCAL_PI;
	vec3 indirectSpecular = radiance * singleScattering;
	indirectSpecular += multiScattering * cosineWeightedIrradiance;
	vec3 indirectDiffuse = diffuse * cosineWeightedIrradiance;
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		indirectSpecular *= sheenEnergyComp;
		indirectDiffuse *= sheenEnergyComp;
	#endif
	reflectedLight.indirectSpecular += indirectSpecular;
	reflectedLight.indirectDiffuse += indirectDiffuse;
}
#define RE_Direct				RE_Direct_Physical
#define RE_Direct_RectArea		RE_Direct_RectArea_Physical
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Physical
#define RE_IndirectSpecular		RE_IndirectSpecular_Physical
float computeSpecularOcclusion( const in float dotNV, const in float ambientOcclusion, const in float roughness ) {
	return saturate( pow( dotNV + ambientOcclusion, exp2( - 16.0 * roughness - 1.0 ) ) - 1.0 + ambientOcclusion );
}`,Wl=`
vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
vec3 geometryClearcoatNormal = vec3( 0.0 );
#ifdef USE_CLEARCOAT
	geometryClearcoatNormal = clearcoatNormal;
#endif
#ifdef USE_IRIDESCENCE
	float dotNVi = saturate( dot( normal, geometryViewDir ) );
	if ( material.iridescenceThickness == 0.0 ) {
		material.iridescence = 0.0;
	} else {
		material.iridescence = saturate( material.iridescence );
	}
	if ( material.iridescence > 0.0 ) {
		vec3 iridescenceFresnelDielectric = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.specularColor );
		vec3 iridescenceFresnelMetallic = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.diffuseColor );
		material.iridescenceFresnel = mix( iridescenceFresnelDielectric, iridescenceFresnelMetallic, material.metalness );
		material.iridescenceF0Dielectric = Schlick_to_F0( iridescenceFresnelDielectric, 1.0, dotNVi );
		material.iridescenceF0Metallic = Schlick_to_F0( iridescenceFresnelMetallic, 1.0, dotNVi );
	}
#endif
#ifdef STANDARD
	float dotNVms = saturate( dot( geometryNormal, geometryViewDir ) );
	material.dfg = texture2D( dfgLUT, vec2( material.roughness, dotNVms ) ).rg;
	#if ( NUM_SUN_LIGHTS > 0 || NUM_DIR_LIGHTS > 0 || NUM_POINT_LIGHTS > 0 || NUM_SPOT_LIGHTS > 0 )
		float EssMs = material.dfg.x + material.dfg.y;
		material.multiScatteringCompensation = 1.0 + material.specularColorBlended * ( 1.0 / EssMs - 1.0 );
	#endif
#endif
IncidentLight directLight;
#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
	PointLight pointLight;
	#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		getPointLightInfo( pointLight, geometryPosition, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS ) && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
		pointLightShadow = pointLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )
	SpotLight spotLight;
	vec4 spotColor;
	vec3 spotLightCoord;
	bool inSpotLightMap;
	#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
		spotLight = spotLights[ i ];
		getSpotLightInfo( spotLight, geometryPosition, directLight );
		#if ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#define SPOT_LIGHT_MAP_INDEX UNROLLED_LOOP_INDEX
		#elif ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		#define SPOT_LIGHT_MAP_INDEX NUM_SPOT_LIGHT_MAPS
		#else
		#define SPOT_LIGHT_MAP_INDEX ( UNROLLED_LOOP_INDEX - NUM_SPOT_LIGHT_SHADOWS + NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#endif
		#if ( SPOT_LIGHT_MAP_INDEX < NUM_SPOT_LIGHT_MAPS )
			spotLightCoord = vSpotLightCoord[ i ].xyz / vSpotLightCoord[ i ].w;
			inSpotLightMap = all( lessThan( abs( spotLightCoord * 2. - 1. ), vec3( 1.0 ) ) );
			spotColor = texture2D( spotLightMap[ SPOT_LIGHT_MAP_INDEX ], spotLightCoord.xy );
			directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;
		#endif
		#undef SPOT_LIGHT_MAP_INDEX
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		spotLightShadow = spotLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SUN_LIGHTS > 0 ) && defined( RE_Direct )
	SunLight sunLight;
	#if defined( USE_SHADOWMAP ) && NUM_SUN_LIGHT_SHADOWS > 0
	SunLightShadow sunLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SUN_LIGHTS; i ++ ) {
		sunLight = sunLights[ i ];
		getSunLightInfo( sunLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SUN_LIGHT_SHADOWS )
		sunLightShadow = sunLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getSunShadow( sunShadowMap[ i ], sunLightShadow, UNROLLED_LOOP_INDEX ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		directionalLightShadow = directionalLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )
	RectAreaLight rectAreaLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_RECT_AREA_LIGHTS; i ++ ) {
		rectAreaLight = rectAreaLights[ i ];
		RE_Direct_RectArea( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if defined( RE_IndirectDiffuse )
	vec3 iblIrradiance = vec3( 0.0 );
	vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
	#if defined( USE_LIGHT_PROBES )
		irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );
	#endif
	#if ( NUM_HEMI_LIGHTS > 0 )
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
			irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );
		}
		#pragma unroll_loop_end
	#endif
	#ifdef USE_LIGHT_PROBES_GRID
		vec3 probeWorldPos = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz;
		vec3 probeWorldNormal = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix );
		irradiance += getLightProbeGridIrradiance( probeWorldPos, probeWorldNormal );
	#endif
#endif
#if defined( RE_IndirectSpecular )
	vec3 radiance = vec3( 0.0 );
	vec3 clearcoatRadiance = vec3( 0.0 );
#endif`,Xl=`#if defined( RE_IndirectDiffuse )
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
		irradiance += lightMapIrradiance;
	#endif
	#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )
		#if defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG )
			iblIrradiance += getIBLIrradiance( geometryNormal );
		#endif
	#endif
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
	#ifdef USE_ANISOTROPY
		vec3 iblRadiance = getIBLAnisotropyRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
	#else
		vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
	#endif
	#ifdef USE_RETROREFLECTION
		#ifdef USE_ANISOTROPY
			vec3 retroIBLRadiance = getIBLAnisotropyRetroRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
		#else
			vec3 retroIBLRadiance = getIBLRetroRadiance( geometryViewDir, geometryNormal, material.roughness );
		#endif
		iblRadiance = mix( iblRadiance, retroIBLRadiance, saturate( material.retroreflectivity ) );
	#endif
	radiance += iblRadiance;
	#ifdef USE_CLEARCOAT
		clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );
	#endif
#endif`,Yl=`#if defined( RE_IndirectDiffuse )
	#if defined( LAMBERT ) || defined( PHONG )
		irradiance += iblIrradiance;
	#endif
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,Kl=`#ifdef USE_LIGHT_PROBES_GRID
uniform highp sampler3D probesSH;
uniform vec3 probesMin;
uniform vec3 probesMax;
uniform vec3 probesResolution;
vec3 getLightProbeGridIrradiance( vec3 worldPos, vec3 worldNormal ) {
	vec3 res = probesResolution;
	vec3 gridRange = probesMax - probesMin;
	vec3 resMinusOne = res - 1.0;
	vec3 probeSpacing = gridRange / resMinusOne;
	vec3 samplePos = worldPos + worldNormal * probeSpacing * 0.5;
	vec3 uvw = clamp( ( samplePos - probesMin ) / gridRange, 0.0, 1.0 );
	uvw = uvw * resMinusOne / res + 0.5 / res;
	float nz          = res.z;
	float paddedSlices = nz + 2.0;
	float atlasDepth  = 7.0 * paddedSlices;
	float uvZBase     = uvw.z * nz + 1.0;
	vec4 s0 = texture( probesSH, vec3( uvw.xy, ( uvZBase                       ) / atlasDepth ) );
	vec4 s1 = texture( probesSH, vec3( uvw.xy, ( uvZBase +       paddedSlices   ) / atlasDepth ) );
	vec4 s2 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 2.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s3 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 3.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s4 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 4.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s5 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 5.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s6 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 6.0 * paddedSlices   ) / atlasDepth ) );
	vec3 c0 = s0.xyz;
	vec3 c1 = vec3( s0.w, s1.xy );
	vec3 c2 = vec3( s1.zw, s2.x );
	vec3 c3 = s2.yzw;
	vec3 c4 = s3.xyz;
	vec3 c5 = vec3( s3.w, s4.xy );
	vec3 c6 = vec3( s4.zw, s5.x );
	vec3 c7 = s5.yzw;
	vec3 c8 = s6.xyz;
	float x = worldNormal.x, y = worldNormal.y, z = worldNormal.z;
	vec3 result = c0 * 0.886227;
	result += c1 * 2.0 * 0.511664 * y;
	result += c2 * 2.0 * 0.511664 * z;
	result += c3 * 2.0 * 0.511664 * x;
	result += c4 * 2.0 * 0.429043 * x * y;
	result += c5 * 2.0 * 0.429043 * y * z;
	result += c6 * ( 0.743125 * z * z - 0.247708 );
	result += c7 * 2.0 * 0.429043 * x * z;
	result += c8 * 0.429043 * ( x * x - y * y );
	return max( result, vec3( 0.0 ) );
}
#endif`,ql=`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,Zl=`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,jl=`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,Ql=`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	vFragDepth = 1.0 + gl_Position.w;
	vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
#endif`,Jl=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,$l=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,ec=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
	#if defined( USE_POINTS_UV )
		vec2 uv = vUv;
	#else
		vec2 uv = ( uvTransform * vec3( gl_PointCoord.x, 1.0 - gl_PointCoord.y, 1 ) ).xy;
	#endif
#endif
#ifdef USE_MAP
	diffuseColor *= texture2D( map, uv );
#endif
#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, uv ).g;
#endif`,tc=`#if defined( USE_POINTS_UV )
	varying vec2 vUv;
#else
	#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
		uniform mat3 uvTransform;
	#endif
#endif
#ifdef USE_MAP
	uniform sampler2D map;
#endif
#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,nc=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,ic=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,ac=`#ifdef USE_INSTANCING_MORPH
	float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	float morphTargetBaseInfluence = texelFetch( morphTexture, ivec2( 0, gl_InstanceID ), 0 ).r;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		morphTargetInfluences[i] =  texelFetch( morphTexture, ivec2( i + 1, gl_InstanceID ), 0 ).r;
	}
#endif`,rc=`#if defined( USE_MORPHCOLORS )
	vColor *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,oc=`#ifdef USE_MORPHNORMALS
	objectNormal *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) objectNormal += getMorph( gl_VertexID, i, 1 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,sc=`#ifdef USE_MORPHTARGETS
	#ifndef USE_INSTANCING_MORPH
		uniform float morphTargetBaseInfluence;
		uniform float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	#endif
	uniform sampler2DArray morphTargetsTexture;
	uniform ivec2 morphTargetsTextureSize;
	vec4 getMorph( const in int vertexIndex, const in int morphTargetIndex, const in int offset ) {
		int texelIndex = vertexIndex * MORPHTARGETS_TEXTURE_STRIDE + offset;
		int y = texelIndex / morphTargetsTextureSize.x;
		int x = texelIndex - y * morphTargetsTextureSize.x;
		ivec3 morphUV = ivec3( x, y, morphTargetIndex );
		return texelFetch( morphTargetsTexture, morphUV, 0 );
	}
#endif`,lc=`#ifdef USE_MORPHTARGETS
	transformed *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) transformed += getMorph( gl_VertexID, i, 0 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,cc=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
#ifdef FLAT_SHADED
	vec3 fdx = dFdx( vViewPosition );
	vec3 fdy = dFdy( vViewPosition );
	vec3 normal = normalize( cross( fdx, fdy ) );
#else
	vec3 normal = normalize( vNormal );
	#ifdef DOUBLE_SIDED
		normal *= faceDirection;
	#endif
#endif
#if defined( USE_NORMALMAP_TANGENTSPACE ) || defined( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY )
	#ifdef USE_TANGENT
		mat3 tbn = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn = getTangentFrame( - vViewPosition, normal,
		#if defined( USE_NORMALMAP )
			vNormalMapUv
		#elif defined( USE_CLEARCOAT_NORMALMAP )
			vClearcoatNormalMapUv
		#else
			vUv
		#endif
		);
	#endif
	#ifdef DOUBLE_SIDED
		tbn[0] *= faceDirection;
		tbn[1] *= faceDirection;
	#endif
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	#ifdef USE_TANGENT
		mat3 tbn2 = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn2 = getTangentFrame( - vViewPosition, normal, vClearcoatNormalMapUv );
	#endif
	#ifdef DOUBLE_SIDED
		tbn2[0] *= faceDirection;
		tbn2[1] *= faceDirection;
	#endif
#endif
vec3 nonPerturbedNormal = normal;`,fc=`#ifdef USE_NORMALMAP_OBJECTSPACE
	normal = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#ifdef FLIP_SIDED
		normal = - normal;
	#endif
	#ifdef DOUBLE_SIDED
		normal = normal * faceDirection;
	#endif
	normal = normalize( normalMatrix * normal );
#elif defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#if defined( USE_PACKED_NORMALMAP )
		mapN = vec3( mapN.xy, sqrt( saturate( 1.0 - dot( mapN.xy, mapN.xy ) ) ) );
	#endif
	mapN.xy *= normalScale;
	normal = normalize( tbn * mapN );
#elif defined( USE_BUMPMAP )
	normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );
#endif`,dc=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,uc=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,hc=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
		#ifdef FLIP_SIDED
			vBitangent = - vBitangent;
		#endif
	#endif
#endif`,pc=`#ifdef USE_NORMALMAP
	uniform sampler2D normalMap;
	uniform vec2 normalScale;
#endif
#ifdef USE_NORMALMAP_OBJECTSPACE
	uniform mat3 normalMatrix;
#endif
#if ! defined ( USE_TANGENT ) && ( defined ( USE_NORMALMAP_TANGENTSPACE ) || defined ( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY ) )
	mat3 getTangentFrame( vec3 eye_pos, vec3 surf_norm, vec2 uv ) {
		vec3 q0 = dFdx( eye_pos.xyz );
		vec3 q1 = dFdy( eye_pos.xyz );
		vec2 st0 = dFdx( uv.st );
		vec2 st1 = dFdy( uv.st );
		vec3 N = surf_norm;
		vec3 q1perp = cross( q1, N );
		vec3 q0perp = cross( N, q0 );
		vec3 T = q1perp * st0.x + q0perp * st1.x;
		vec3 B = q1perp * st0.y + q0perp * st1.y;
		float det = max( dot( T, T ), dot( B, B ) );
		float scale = ( det == 0.0 ) ? 0.0 : inversesqrt( det );
		return mat3( T * scale, B * scale, N );
	}
#endif`,mc=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,_c=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,gc=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,vc=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,Sc=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,Ec=`vec3 packNormalToRGB( const in vec3 normal ) {
	return normalize( normal ) * 0.5 + 0.5;
}
vec3 unpackRGBToNormal( const in vec3 rgb ) {
	return 2.0 * rgb.xyz - 1.0;
}
const float PackUpscale = 256. / 255.;const float UnpackDownscale = 255. / 256.;const float ShiftRight8 = 1. / 256.;
const float Inv255 = 1. / 255.;
const vec4 PackFactors = vec4( 1.0, 256.0, 256.0 * 256.0, 256.0 * 256.0 * 256.0 );
const vec2 UnpackFactors2 = vec2( UnpackDownscale, 1.0 / PackFactors.g );
const vec3 UnpackFactors3 = vec3( UnpackDownscale / PackFactors.rg, 1.0 / PackFactors.b );
const vec4 UnpackFactors4 = vec4( UnpackDownscale / PackFactors.rgb, 1.0 / PackFactors.a );
vec4 packDepthToRGBA( const in float v ) {
	if( v <= 0.0 )
		return vec4( 0., 0., 0., 0. );
	if( v >= 1.0 )
		return vec4( 1., 1., 1., 1. );
	float vuf;
	float af = modf( v * PackFactors.a, vuf );
	float bf = modf( vuf * ShiftRight8, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec4( vuf * Inv255, gf * PackUpscale, bf * PackUpscale, af );
}
vec3 packDepthToRGB( const in float v ) {
	if( v <= 0.0 )
		return vec3( 0., 0., 0. );
	if( v >= 1.0 )
		return vec3( 1., 1., 1. );
	float vuf;
	float bf = modf( v * PackFactors.b, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec3( vuf * Inv255, gf * PackUpscale, bf );
}
vec2 packDepthToRG( const in float v ) {
	if( v <= 0.0 )
		return vec2( 0., 0. );
	if( v >= 1.0 )
		return vec2( 1., 1. );
	float vuf;
	float gf = modf( v * 256., vuf );
	return vec2( vuf * Inv255, gf );
}
float unpackRGBAToDepth( const in vec4 v ) {
	return dot( v, UnpackFactors4 );
}
float unpackRGBToDepth( const in vec3 v ) {
	return dot( v, UnpackFactors3 );
}
float unpackRGToDepth( const in vec2 v ) {
	return v.r * UnpackFactors2.r + v.g * UnpackFactors2.g;
}
vec4 pack2HalfToRGBA( const in vec2 v ) {
	vec4 r = vec4( v.x, fract( v.x * 255.0 ), v.y, fract( v.y * 255.0 ) );
	return vec4( r.x - r.y / 255.0, r.y, r.z - r.w / 255.0, r.w );
}
vec2 unpackRGBATo2Half( const in vec4 v ) {
	return vec2( v.x + ( v.y / 255.0 ), v.z + ( v.w / 255.0 ) );
}
float viewZToOrthographicDepth( const in float viewZ, const in float near, const in float far ) {
	return ( viewZ + near ) / ( near - far );
}
float orthographicDepthToViewZ( const in float depth, const in float near, const in float far ) {
	#ifdef USE_REVERSED_DEPTH_BUFFER
	
		return depth * ( far - near ) - far;
	#else
		return depth * ( near - far ) - near;
	#endif
}
float viewZToPerspectiveDepth( const in float viewZ, const in float near, const in float far ) {
	return ( ( near + viewZ ) * far ) / ( ( far - near ) * viewZ );
}
float perspectiveDepthToViewZ( const in float depth, const in float near, const in float far ) {
	
	#ifdef USE_REVERSED_DEPTH_BUFFER
		return ( near * far ) / ( ( near - far ) * depth - near );
	#else
		return ( near * far ) / ( ( far - near ) * depth - far );
	#endif
}`,Mc=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,xc=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,Tc=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,bc=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,Ac=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,Rc=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,Cc=`#if NUM_SPOT_LIGHT_COORDS > 0
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#if NUM_SPOT_LIGHT_MAPS > 0
	uniform sampler2D spotLightMap[ NUM_SPOT_LIGHT_MAPS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
		#define SUN_LIGHT_CASCADES 2
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow sunShadowMap[ NUM_SUN_LIGHT_SHADOWS ];
		#else
			uniform sampler2D sunShadowMap[ NUM_SUN_LIGHT_SHADOWS ];
		#endif
		uniform mat4 sunShadowMatrix[ NUM_SUN_LIGHT_SHADOWS * SUN_LIGHT_CASCADES ];
		uniform vec4 sunShadowCascade[ NUM_SUN_LIGHT_SHADOWS * SUN_LIGHT_CASCADES ];
		varying vec4 vSunShadowWorldPosition;
		varying vec3 vSunShadowWorldNormal;
		struct SunLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SunLightShadow sunLightShadows[ NUM_SUN_LIGHT_SHADOWS ];
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#else
			uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#endif
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#else
			uniform sampler2D spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#endif
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform samplerCubeShadow pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#elif defined( SHADOWMAP_TYPE_BASIC )
			uniform samplerCube pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#endif
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float interleavedGradientNoise( vec2 position ) {
			return fract( 52.9829189 * fract( dot( position, vec2( 0.06711056, 0.00583715 ) ) ) );
		}
		vec2 vogelDiskSample( int sampleIndex, int samplesCount, float phi ) {
			const float goldenAngle = 2.399963229728653;
			float r = sqrt( ( float( sampleIndex ) + 0.5 ) / float( samplesCount ) );
			float theta = float( sampleIndex ) * goldenAngle + phi;
			return vec2( cos( theta ), sin( theta ) ) * r;
		}
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			shadowCoord.z += shadowBias;
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
				float radius = shadowRadius * texelSize.x;
				float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
				shadow = (
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 0, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 1, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 2, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 3, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 4, 5, phi ) * radius, shadowCoord.z ) )
				) * 0.2;
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#elif defined( SHADOWMAP_TYPE_VSM )
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 distribution = texture2D( shadowMap, shadowCoord.xy ).rg;
				float mean = distribution.x;
				float variance = distribution.y * distribution.y;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					float hard_shadow = step( mean, shadowCoord.z );
				#else
					float hard_shadow = step( shadowCoord.z, mean );
				#endif
				
				if ( hard_shadow == 1.0 ) {
					shadow = 1.0;
				} else {
					variance = max( variance, 0.0000001 );
					float d = shadowCoord.z - mean;
					float p_max = variance / ( variance + d * d );
					p_max = clamp( ( p_max - 0.3 ) / 0.65, 0.0, 1.0 );
					shadow = max( hard_shadow, p_max );
				}
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#else
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				float depth = texture2D( shadowMap, shadowCoord.xy ).r;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					shadow = step( depth, shadowCoord.z );
				#else
					shadow = step( shadowCoord.z, depth );
				#endif
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#endif
	#if NUM_SUN_LIGHT_SHADOWS > 0
		float getSunShadow(
			#if defined( SHADOWMAP_TYPE_PCF )
				sampler2DShadow shadowMap,
			#else
				sampler2D shadowMap,
			#endif
			SunLightShadow sunLightShadow,
			int shadowIndex
		) {
			vec4 shadowWorldPosition = vec4( vSunShadowWorldPosition.xyz + vSunShadowWorldNormal * sunLightShadow.shadowNormalBias, 1.0 );
			float viewDepth = vSunShadowWorldPosition.w;
			int cascadeOffset = shadowIndex * SUN_LIGHT_CASCADES;
			float shadow = 1.0;
			for ( int i = SUN_LIGHT_CASCADES - 1; i >= 0; i -- ) {
				vec4 cascade = sunShadowCascade[ cascadeOffset + i ];
				if ( viewDepth >= cascade.x && viewDepth < cascade.y ) {
					float cascadeShadow = getShadow(
						shadowMap,
						sunLightShadow.shadowMapSize,
						sunLightShadow.shadowIntensity,
						sunLightShadow.shadowBias,
						sunLightShadow.shadowRadius,
						sunShadowMatrix[ cascadeOffset + i ] * shadowWorldPosition
					);
					shadow = mix( cascadeShadow, shadow, smoothstep( cascade.z, cascade.y, viewDepth ) );
				}
			}
			return shadow;
		}
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
	#if defined( SHADOWMAP_TYPE_PCF )
	float getPointShadow( samplerCubeShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 bd3D = normalize( lightToPosition );
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			#ifdef USE_REVERSED_DEPTH_BUFFER
				float dp = ( shadowCameraNear * ( shadowCameraFar - viewSpaceZ ) ) / ( viewSpaceZ * ( shadowCameraFar - shadowCameraNear ) );
				dp -= shadowBias;
			#else
				float dp = ( shadowCameraFar * ( viewSpaceZ - shadowCameraNear ) ) / ( viewSpaceZ * ( shadowCameraFar - shadowCameraNear ) );
				dp += shadowBias;
			#endif
			float texelSize = shadowRadius / shadowMapSize.x;
			vec3 absDir = abs( bd3D );
			vec3 tangent = absDir.x > absDir.z ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 );
			tangent = normalize( cross( bd3D, tangent ) );
			vec3 bitangent = cross( bd3D, tangent );
			float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
			vec2 sample0 = vogelDiskSample( 0, 5, phi );
			vec2 sample1 = vogelDiskSample( 1, 5, phi );
			vec2 sample2 = vogelDiskSample( 2, 5, phi );
			vec2 sample3 = vogelDiskSample( 3, 5, phi );
			vec2 sample4 = vogelDiskSample( 4, 5, phi );
			shadow = (
				texture( shadowMap, vec4( bd3D + ( tangent * sample0.x + bitangent * sample0.y ) * texelSize, dp ) ) +
				texture( shadowMap, vec4( bd3D + ( tangent * sample1.x + bitangent * sample1.y ) * texelSize, dp ) ) +
				texture( shadowMap, vec4( bd3D + ( tangent * sample2.x + bitangent * sample2.y ) * texelSize, dp ) ) +
				texture( shadowMap, vec4( bd3D + ( tangent * sample3.x + bitangent * sample3.y ) * texelSize, dp ) ) +
				texture( shadowMap, vec4( bd3D + ( tangent * sample4.x + bitangent * sample4.y ) * texelSize, dp ) )
			) * 0.2;
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#elif defined( SHADOWMAP_TYPE_BASIC )
	float getPointShadow( samplerCube shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			float dp = ( shadowCameraFar * ( viewSpaceZ - shadowCameraNear ) ) / ( viewSpaceZ * ( shadowCameraFar - shadowCameraNear ) );
			dp += shadowBias;
			vec3 bd3D = normalize( lightToPosition );
			float depth = textureCube( shadowMap, bd3D ).r;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				depth = 1.0 - depth;
			#endif
			shadow = step( dp, depth );
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#endif
	#endif
#endif`,Pc=`#if NUM_SPOT_LIGHT_COORDS > 0
	uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
		varying vec4 vSunShadowWorldPosition;
		varying vec3 vSunShadowWorldNormal;
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform mat4 pointShadowMatrix[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
#endif`,wc=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_SUN_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
	#ifdef HAS_NORMAL
		vec3 shadowWorldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
	#else
		vec3 shadowWorldNormal = vec3( 0.0 );
	#endif
	vec4 shadowWorldPosition;
#endif
#if defined( USE_SHADOWMAP )
	#if NUM_SUN_LIGHT_SHADOWS > 0
		vSunShadowWorldPosition = vec4( worldPosition.xyz, - mvPosition.z );
		vSunShadowWorldNormal = shadowWorldNormal;
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );
			vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * pointLightShadows[ i ].shadowNormalBias, 0 );
			vPointShadowCoord[ i ] = pointShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
#endif
#if NUM_SPOT_LIGHT_COORDS > 0
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_COORDS; i ++ ) {
		shadowWorldPosition = worldPosition;
		#if ( defined( USE_SHADOWMAP ) && UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
			shadowWorldPosition.xyz += shadowWorldNormal * spotLightShadows[ i ].shadowNormalBias;
		#endif
		vSpotLightCoord[ i ] = spotLightMatrix[ i ] * shadowWorldPosition;
	}
	#pragma unroll_loop_end
#endif`,Lc=`float getShadowMask() {
	float shadow = 1.0;
	#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
	SunLightShadow sunLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SUN_LIGHT_SHADOWS; i ++ ) {
		sunLight = sunLightShadows[ i ];
		shadow *= receiveShadow ? getSunShadow( sunShadowMap[ i ], sunLight, UNROLLED_LOOP_INDEX ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
		directionalLight = directionalLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( directionalShadowMap[ i ], directionalLight.shadowMapSize, directionalLight.shadowIntensity, directionalLight.shadowBias, directionalLight.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {
		spotLight = spotLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( spotShadowMap[ i ], spotLight.shadowMapSize, spotLight.shadowIntensity, spotLight.shadowBias, spotLight.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0 && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
	PointLightShadow pointLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
		pointLight = pointLightShadows[ i ];
		shadow *= receiveShadow ? getPointShadow( pointShadowMap[ i ], pointLight.shadowMapSize, pointLight.shadowIntensity, pointLight.shadowBias, pointLight.shadowRadius, vPointShadowCoord[ i ], pointLight.shadowCameraNear, pointLight.shadowCameraFar ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#endif
	return shadow;
}`,Dc=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,Uc=`#ifdef USE_SKINNING
	uniform mat4 bindMatrix;
	uniform mat4 bindMatrixInverse;
	uniform highp sampler2D boneTexture;
	mat4 getBoneMatrix( const in float i ) {
		int size = textureSize( boneTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( boneTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( boneTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( boneTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( boneTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
#endif`,yc=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,Ic=`#ifdef USE_SKINNING
	mat4 skinMatrix = mat4( 0.0 );
	skinMatrix += skinWeight.x * boneMatX;
	skinMatrix += skinWeight.y * boneMatY;
	skinMatrix += skinWeight.z * boneMatZ;
	skinMatrix += skinWeight.w * boneMatW;
	skinMatrix = bindMatrixInverse * skinMatrix * bindMatrix;
	objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;
	#ifdef USE_TANGENT
		objectTangent = vec4( skinMatrix * vec4( objectTangent, 0.0 ) ).xyz;
	#endif
#endif`,Nc=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,Oc=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,Fc=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,Bc=`#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
uniform float toneMappingExposure;
vec3 LinearToneMapping( vec3 color ) {
	return saturate( toneMappingExposure * color );
}
vec3 ReinhardToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	return saturate( color / ( vec3( 1.0 ) + color ) );
}
vec3 CineonToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	color = max( vec3( 0.0 ), color - 0.004 );
	return pow( ( color * ( 6.2 * color + 0.5 ) ) / ( color * ( 6.2 * color + 1.7 ) + 0.06 ), vec3( 2.2 ) );
}
vec3 RRTAndODTFit( vec3 v ) {
	vec3 a = v * ( v + 0.0245786 ) - 0.000090537;
	vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;
	return a / b;
}
vec3 ACESFilmicToneMapping( vec3 color ) {
	const mat3 ACESInputMat = mat3(
		vec3( 0.59719, 0.07600, 0.02840 ),		vec3( 0.35458, 0.90834, 0.13383 ),
		vec3( 0.04823, 0.01566, 0.83777 )
	);
	const mat3 ACESOutputMat = mat3(
		vec3(  1.60475, -0.10208, -0.00327 ),		vec3( -0.53108,  1.10813, -0.07276 ),
		vec3( -0.07367, -0.00605,  1.07602 )
	);
	color *= toneMappingExposure / 0.6;
	color = ACESInputMat * color;
	color = RRTAndODTFit( color );
	color = ACESOutputMat * color;
	return saturate( color );
}
const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(
	vec3( 1.6605, - 0.1246, - 0.0182 ),
	vec3( - 0.5876, 1.1329, - 0.1006 ),
	vec3( - 0.0728, - 0.0083, 1.1187 )
);
const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(
	vec3( 0.6274, 0.0691, 0.0164 ),
	vec3( 0.3293, 0.9195, 0.0880 ),
	vec3( 0.0433, 0.0113, 0.8956 )
);
vec3 agxDefaultContrastApprox( vec3 x ) {
	vec3 x2 = x * x;
	vec3 x4 = x2 * x2;
	return + 15.5 * x4 * x2
		- 40.14 * x4 * x
		+ 31.96 * x4
		- 6.868 * x2 * x
		+ 0.4298 * x2
		+ 0.1191 * x
		- 0.00232;
}
vec3 AgXToneMapping( vec3 color ) {
	const mat3 AgXInsetMatrix = mat3(
		vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),
		vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),
		vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 )
	);
	const mat3 AgXOutsetMatrix = mat3(
		vec3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ),
		vec3( - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ),
		vec3( - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 )
	);
	const float AgxMinEv = - 12.47393;	const float AgxMaxEv = 4.026069;
	color *= toneMappingExposure;
	color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;
	color = AgXInsetMatrix * color;
	color = max( color, 1e-10 );	color = log2( color );
	color = ( color - AgxMinEv ) / ( AgxMaxEv - AgxMinEv );
	color = clamp( color, 0.0, 1.0 );
	color = agxDefaultContrastApprox( color );
	color = AgXOutsetMatrix * color;
	color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) );
	color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
	color = clamp( color, 0.0, 1.0 );
	return color;
}
vec3 NeutralToneMapping( vec3 color ) {
	const float StartCompression = 0.8 - 0.04;
	const float Desaturation = 0.15;
	color *= toneMappingExposure;
	float x = min( color.r, min( color.g, color.b ) );
	float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
	color -= offset;
	float peak = max( color.r, max( color.g, color.b ) );
	if ( peak < StartCompression ) return color;
	float d = 1. - StartCompression;
	float newPeak = 1. - d * d / ( peak + d - StartCompression );
	color *= newPeak / peak;
	float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );
	return mix( color, vec3( newPeak ), g );
}
vec3 CustomToneMapping( vec3 color ) { return color; }`,Hc=`#ifdef USE_TRANSMISSION
	material.transmission = transmission;
	material.transmissionAlpha = 1.0;
	material.thickness = thickness;
	material.attenuationDistance = attenuationDistance;
	material.attenuationColor = attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		material.transmission *= texture2D( transmissionMap, vTransmissionMapUv ).r;
	#endif
	#ifdef USE_THICKNESSMAP
		material.thickness *= texture2D( thicknessMap, vThicknessMapUv ).g;
	#endif
	vec3 pos = vWorldPosition;
	vec3 v = normalize( cameraPosition - pos );
	vec3 n = transformNormalByInverseViewMatrix( normal, viewMatrix );
	vec4 transmitted = getIBLVolumeRefraction(
		n, v, material.roughness, material.diffuseContribution, material.specularColorBlended, material.specularF90,
		pos, modelMatrix, viewMatrix, projectionMatrix, material.dispersion, material.ior, material.thickness,
		material.attenuationColor, material.attenuationDistance );
	material.transmissionAlpha = mix( material.transmissionAlpha, transmitted.a, material.transmission );
	totalDiffuse = mix( totalDiffuse, transmitted.rgb, material.transmission );
#endif`,Gc=`#ifdef USE_TRANSMISSION
	uniform float transmission;
	uniform float thickness;
	uniform float attenuationDistance;
	uniform vec3 attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		uniform sampler2D transmissionMap;
	#endif
	#ifdef USE_THICKNESSMAP
		uniform sampler2D thicknessMap;
	#endif
	uniform vec2 transmissionSamplerSize;
	uniform sampler2D transmissionSamplerMap;
	uniform mat4 modelMatrix;
	uniform mat4 projectionMatrix;
	varying vec3 vWorldPosition;
	float w0( float a ) {
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - a + 3.0 ) - 3.0 ) + 1.0 );
	}
	float w1( float a ) {
		return ( 1.0 / 6.0 ) * ( a *  a * ( 3.0 * a - 6.0 ) + 4.0 );
	}
	float w2( float a ){
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - 3.0 * a + 3.0 ) + 3.0 ) + 1.0 );
	}
	float w3( float a ) {
		return ( 1.0 / 6.0 ) * ( a * a * a );
	}
	float g0( float a ) {
		return w0( a ) + w1( a );
	}
	float g1( float a ) {
		return w2( a ) + w3( a );
	}
	float h0( float a ) {
		return - 1.0 + w1( a ) / ( w0( a ) + w1( a ) );
	}
	float h1( float a ) {
		return 1.0 + w3( a ) / ( w2( a ) + w3( a ) );
	}
	vec4 bicubic( sampler2D tex, vec2 uv, vec4 texelSize, float lod ) {
		uv = uv * texelSize.zw + 0.5;
		vec2 iuv = floor( uv );
		vec2 fuv = fract( uv );
		float g0x = g0( fuv.x );
		float g1x = g1( fuv.x );
		float h0x = h0( fuv.x );
		float h1x = h1( fuv.x );
		float h0y = h0( fuv.y );
		float h1y = h1( fuv.y );
		vec2 p0 = ( vec2( iuv.x + h0x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p1 = ( vec2( iuv.x + h1x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p2 = ( vec2( iuv.x + h0x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		vec2 p3 = ( vec2( iuv.x + h1x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		return g0( fuv.y ) * ( g0x * textureLod( tex, p0, lod ) + g1x * textureLod( tex, p1, lod ) ) +
			g1( fuv.y ) * ( g0x * textureLod( tex, p2, lod ) + g1x * textureLod( tex, p3, lod ) );
	}
	vec4 textureBicubic( sampler2D sampler, vec2 uv, float lod ) {
		vec2 fLodSize = vec2( textureSize( sampler, int( lod ) ) );
		vec2 cLodSize = vec2( textureSize( sampler, int( lod + 1.0 ) ) );
		vec2 fLodSizeInv = 1.0 / fLodSize;
		vec2 cLodSizeInv = 1.0 / cLodSize;
		vec4 fSample = bicubic( sampler, uv, vec4( fLodSizeInv, fLodSize ), floor( lod ) );
		vec4 cSample = bicubic( sampler, uv, vec4( cLodSizeInv, cLodSize ), ceil( lod ) );
		return mix( fSample, cSample, fract( lod ) );
	}
	vec3 getVolumeTransmissionRay( const in vec3 n, const in vec3 v, const in float thickness, const in float ior, const in mat4 modelMatrix ) {
		vec3 refractionVector = refract( - v, normalize( n ), 1.0 / ior );
		vec3 modelScale;
		modelScale.x = length( vec3( modelMatrix[ 0 ].xyz ) );
		modelScale.y = length( vec3( modelMatrix[ 1 ].xyz ) );
		modelScale.z = length( vec3( modelMatrix[ 2 ].xyz ) );
		return normalize( refractionVector ) * thickness * modelScale;
	}
	float applyIorToRoughness( const in float roughness, const in float ior ) {
		return roughness * clamp( ior * 2.0 - 2.0, 0.0, 1.0 );
	}
	vec4 getTransmissionSample( const in vec2 fragCoord, const in float roughness, const in float ior ) {
		float lod = log2( transmissionSamplerSize.x ) * applyIorToRoughness( roughness, ior );
		return textureBicubic( transmissionSamplerMap, fragCoord.xy, lod );
	}
	vec3 volumeAttenuation( const in float transmissionDistance, const in vec3 attenuationColor, const in float attenuationDistance ) {
		if ( isinf( attenuationDistance ) ) {
			return vec3( 1.0 );
		} else {
			vec3 attenuationCoefficient = -log( attenuationColor ) / attenuationDistance;
			vec3 transmittance = exp( - attenuationCoefficient * transmissionDistance );			return transmittance;
		}
	}
	vec4 getIBLVolumeRefraction( const in vec3 n, const in vec3 v, const in float roughness, const in vec3 diffuseColor,
		const in vec3 specularColor, const in float specularF90, const in vec3 position, const in mat4 modelMatrix,
		const in mat4 viewMatrix, const in mat4 projMatrix, const in float dispersion, const in float ior, const in float thickness,
		const in vec3 attenuationColor, const in float attenuationDistance ) {
		vec4 transmittedLight;
		vec3 transmittance;
		#ifdef USE_DISPERSION
			float halfSpread = ( ior - 1.0 ) * 0.025 * dispersion;
			vec3 iors = vec3( ior - halfSpread, ior, ior + halfSpread );
			for ( int i = 0; i < 3; i ++ ) {
				vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, iors[ i ], modelMatrix );
				vec3 refractedRayExit = position + transmissionRay;
				vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
				vec2 refractionCoords = ndcPos.xy / ndcPos.w;
				refractionCoords += 1.0;
				refractionCoords /= 2.0;
				vec4 transmissionSample = getTransmissionSample( refractionCoords, roughness, iors[ i ] );
				transmittedLight[ i ] = transmissionSample[ i ];
				transmittedLight.a += transmissionSample.a;
				transmittance[ i ] = diffuseColor[ i ] * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance )[ i ];
			}
			transmittedLight.a /= 3.0;
		#else
			vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, ior, modelMatrix );
			vec3 refractedRayExit = position + transmissionRay;
			vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
			vec2 refractionCoords = ndcPos.xy / ndcPos.w;
			refractionCoords += 1.0;
			refractionCoords /= 2.0;
			transmittedLight = getTransmissionSample( refractionCoords, roughness, ior );
			transmittance = diffuseColor * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance );
		#endif
		vec3 attenuatedColor = transmittance * transmittedLight.rgb;
		vec3 F = EnvironmentBRDF( n, v, specularColor, specularF90, roughness );
		float transmittanceFactor = ( transmittance.r + transmittance.g + transmittance.b ) / 3.0;
		return vec4( ( 1.0 - F ) * attenuatedColor, 1.0 - ( 1.0 - transmittedLight.a ) * transmittanceFactor );
	}
#endif`,Vc=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_SPECULARMAP
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,kc=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	uniform mat3 mapTransform;
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	uniform mat3 alphaMapTransform;
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	uniform mat3 lightMapTransform;
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	uniform mat3 aoMapTransform;
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	uniform mat3 bumpMapTransform;
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	uniform mat3 normalMapTransform;
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_DISPLACEMENTMAP
	uniform mat3 displacementMapTransform;
	varying vec2 vDisplacementMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	uniform mat3 emissiveMapTransform;
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	uniform mat3 metalnessMapTransform;
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	uniform mat3 roughnessMapTransform;
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	uniform mat3 anisotropyMapTransform;
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	uniform mat3 clearcoatMapTransform;
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform mat3 clearcoatNormalMapTransform;
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform mat3 clearcoatRoughnessMapTransform;
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	uniform mat3 sheenColorMapTransform;
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	uniform mat3 sheenRoughnessMapTransform;
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	uniform mat3 iridescenceMapTransform;
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform mat3 iridescenceThicknessMapTransform;
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SPECULARMAP
	uniform mat3 specularMapTransform;
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	uniform mat3 specularColorMapTransform;
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	uniform mat3 specularIntensityMapTransform;
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,zc=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	vUv = vec3( uv, 1 ).xy;
#endif
#ifdef USE_MAP
	vMapUv = ( mapTransform * vec3( MAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ALPHAMAP
	vAlphaMapUv = ( alphaMapTransform * vec3( ALPHAMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_LIGHTMAP
	vLightMapUv = ( lightMapTransform * vec3( LIGHTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_AOMAP
	vAoMapUv = ( aoMapTransform * vec3( AOMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_BUMPMAP
	vBumpMapUv = ( bumpMapTransform * vec3( BUMPMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_NORMALMAP
	vNormalMapUv = ( normalMapTransform * vec3( NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DISPLACEMENTMAP
	vDisplacementMapUv = ( displacementMapTransform * vec3( DISPLACEMENTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_EMISSIVEMAP
	vEmissiveMapUv = ( emissiveMapTransform * vec3( EMISSIVEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_METALNESSMAP
	vMetalnessMapUv = ( metalnessMapTransform * vec3( METALNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ROUGHNESSMAP
	vRoughnessMapUv = ( roughnessMapTransform * vec3( ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ANISOTROPYMAP
	vAnisotropyMapUv = ( anisotropyMapTransform * vec3( ANISOTROPYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOATMAP
	vClearcoatMapUv = ( clearcoatMapTransform * vec3( CLEARCOATMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	vClearcoatNormalMapUv = ( clearcoatNormalMapTransform * vec3( CLEARCOAT_NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	vClearcoatRoughnessMapUv = ( clearcoatRoughnessMapTransform * vec3( CLEARCOAT_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCEMAP
	vIridescenceMapUv = ( iridescenceMapTransform * vec3( IRIDESCENCEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	vIridescenceThicknessMapUv = ( iridescenceThicknessMapTransform * vec3( IRIDESCENCE_THICKNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_COLORMAP
	vSheenColorMapUv = ( sheenColorMapTransform * vec3( SHEEN_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	vSheenRoughnessMapUv = ( sheenRoughnessMapTransform * vec3( SHEEN_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULARMAP
	vSpecularMapUv = ( specularMapTransform * vec3( SPECULARMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_COLORMAP
	vSpecularColorMapUv = ( specularColorMapTransform * vec3( SPECULAR_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	vSpecularIntensityMapUv = ( specularIntensityMapTransform * vec3( SPECULAR_INTENSITYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_TRANSMISSIONMAP
	vTransmissionMapUv = ( transmissionMapTransform * vec3( TRANSMISSIONMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_THICKNESSMAP
	vThicknessMapUv = ( thicknessMapTransform * vec3( THICKNESSMAP_UV, 1 ) ).xy;
#endif`,Wc=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`;const Xc=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,Yc=`uniform sampler2D t2D;
uniform float backgroundIntensity;
varying vec2 vUv;
void main() {
	vec4 texColor = texture2D( t2D, vUv );
	#ifdef DECODE_VIDEO_TEXTURE
		texColor = vec4( mix( pow( texColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), texColor.rgb * 0.0773993808, vec3( lessThanEqual( texColor.rgb, vec3( 0.04045 ) ) ) ), texColor.w );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Kc=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,qc=`#ifdef ENVMAP_TYPE_CUBE
	uniform samplerCube envMap;
#elif defined( ENVMAP_TYPE_CUBE_UV )
	uniform sampler2D envMap;
#endif
uniform float backgroundBlurriness;
uniform float backgroundIntensity;
uniform mat3 backgroundRotation;
varying vec3 vWorldDirection;
#include <cube_uv_reflection_fragment>
void main() {
	#ifdef ENVMAP_TYPE_CUBE
		vec4 texColor = textureCube( envMap, backgroundRotation * vWorldDirection );
	#elif defined( ENVMAP_TYPE_CUBE_UV )
		vec4 texColor = textureCubeUV( envMap, backgroundRotation * vWorldDirection, backgroundBlurriness );
	#else
		vec4 texColor = vec4( 0.0, 0.0, 0.0, 1.0 );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Zc=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,jc=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Qc=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
varying vec2 vHighPrecisionZW;
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vHighPrecisionZW = gl_Position.zw;
}`,Jc=`#if DEPTH_PACKING == 3200
	uniform float opacity;
#endif
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
varying vec2 vHighPrecisionZW;
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#if DEPTH_PACKING == 3200
		diffuseColor.a = opacity;
	#endif
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <logdepthbuf_fragment>
	#ifdef USE_REVERSED_DEPTH_BUFFER
		float fragCoordZ = vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ];
	#else
		float fragCoordZ = 0.5 * vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ] + 0.5;
	#endif
	#if DEPTH_PACKING == 3200
		gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );
	#elif DEPTH_PACKING == 3201
		gl_FragColor = packDepthToRGBA( fragCoordZ );
	#elif DEPTH_PACKING == 3202
		gl_FragColor = vec4( packDepthToRGB( fragCoordZ ), 1.0 );
	#elif DEPTH_PACKING == 3203
		gl_FragColor = vec4( packDepthToRG( fragCoordZ ), 0.0, 1.0 );
	#endif
}`,$c=`#define DISTANCE
varying vec3 vWorldPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <worldpos_vertex>
	#include <clipping_planes_vertex>
	vWorldPosition = worldPosition.xyz;
}`,ef=`#define DISTANCE
uniform vec3 referencePosition;
uniform float nearDistance;
uniform float farDistance;
varying vec3 vWorldPosition;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	float dist = length( vWorldPosition - referencePosition );
	dist = ( dist - nearDistance ) / ( farDistance - nearDistance );
	dist = saturate( dist );
	gl_FragColor = vec4( dist, 0.0, 0.0, 1.0 );
}`,tf=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,nf=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,af=`uniform float scale;
attribute float lineDistance;
varying float vLineDistance;
#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	vLineDistance = scale * lineDistance;
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,rf=`uniform vec3 diffuse;
uniform float opacity;
uniform float dashSize;
uniform float totalSize;
varying float vLineDistance;
#include <common>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	if ( mod( vLineDistance, totalSize ) > dashSize ) {
		discard;
	}
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,of=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinbase_vertex>
		#include <skinnormal_vertex>
		#include <defaultnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <fog_vertex>
}`,sf=`uniform vec3 diffuse;
uniform float opacity;
#ifndef FLAT_SHADED
	varying vec3 vNormal;
#endif
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		reflectedLight.indirectDiffuse += lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;
	#else
		reflectedLight.indirectDiffuse += vec3( 1.0 );
	#endif
	#include <aomap_fragment>
	reflectedLight.indirectDiffuse *= diffuseColor.rgb;
	vec3 outgoingLight = reflectedLight.indirectDiffuse;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,lf=`#define LAMBERT
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,cf=`#define LAMBERT
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <cube_uv_reflection_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_lambert_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_lambert_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,ff=`#define MATCAP
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <displacementmap_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
	vViewPosition = - mvPosition.xyz;
}`,df=`#define MATCAP
uniform vec3 diffuse;
uniform float opacity;
uniform sampler2D matcap;
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	vec3 viewDir = normalize( vViewPosition );
	vec3 x = normalize( vec3( viewDir.z, 0.0, - viewDir.x ) );
	vec3 y = cross( viewDir, x );
	vec2 uv = vec2( dot( x, normal ), dot( y, normal ) ) * 0.495 + 0.5;
	#ifdef USE_MATCAP
		vec4 matcapColor = texture2D( matcap, uv );
	#else
		vec4 matcapColor = vec4( vec3( mix( 0.2, 0.8, uv.y ) ), 1.0 );
	#endif
	vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,uf=`#define NORMAL
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	vViewPosition = - mvPosition.xyz;
#endif
}`,hf=`#define NORMAL
uniform float opacity;
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <uv_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 0.0, 0.0, 0.0, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	gl_FragColor = vec4( normalize( normal ) * 0.5 + 0.5, diffuseColor.a );
	#ifdef OPAQUE
		gl_FragColor.a = 1.0;
	#endif
}`,pf=`#define PHONG
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,mf=`#define PHONG
uniform vec3 diffuse;
uniform vec3 emissive;
uniform vec3 specular;
uniform float shininess;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <cube_uv_reflection_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_phong_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_phong_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,_f=`#define STANDARD
varying vec3 vViewPosition;
#ifdef USE_TRANSMISSION
	varying vec3 vWorldPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
#ifdef USE_TRANSMISSION
	vWorldPosition = worldPosition.xyz;
#endif
}`,gf=`#define STANDARD
#ifdef PHYSICAL
	#define IOR
	#define USE_SPECULAR
#endif
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float roughness;
uniform float metalness;
uniform float opacity;
#ifdef IOR
	uniform float ior;
#endif
#ifdef USE_SPECULAR
	uniform float specularIntensity;
	uniform vec3 specularColor;
	#ifdef USE_SPECULAR_COLORMAP
		uniform sampler2D specularColorMap;
	#endif
	#ifdef USE_SPECULAR_INTENSITYMAP
		uniform sampler2D specularIntensityMap;
	#endif
#endif
#ifdef USE_CLEARCOAT
	uniform float clearcoat;
	uniform float clearcoatRoughness;
#endif
#ifdef USE_DISPERSION
	uniform float dispersion;
#endif
#ifdef USE_RETROREFLECTION
	uniform float retroreflectivity;
#endif
#ifdef USE_IRIDESCENCE
	uniform float iridescence;
	uniform float iridescenceIOR;
	uniform float iridescenceThicknessMinimum;
	uniform float iridescenceThicknessMaximum;
#endif
#ifdef USE_SHEEN
	uniform vec3 sheenColor;
	uniform float sheenRoughness;
	#ifdef USE_SHEEN_COLORMAP
		uniform sampler2D sheenColorMap;
	#endif
	#ifdef USE_SHEEN_ROUGHNESSMAP
		uniform sampler2D sheenRoughnessMap;
	#endif
#endif
#ifdef USE_ANISOTROPY
	uniform vec2 anisotropyVector;
	#ifdef USE_ANISOTROPYMAP
		uniform sampler2D anisotropyMap;
	#endif
#endif
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <iridescence_fragment>
#include <cube_uv_reflection_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_physical_pars_fragment>
#include <transmission_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <clearcoat_pars_fragment>
#include <iridescence_pars_fragment>
#include <roughnessmap_pars_fragment>
#include <metalnessmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <roughnessmap_fragment>
	#include <metalnessmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <clearcoat_normal_fragment_begin>
	#include <clearcoat_normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_physical_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
	vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
	#include <transmission_fragment>
	vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
	#ifdef USE_SHEEN
 
		outgoingLight = outgoingLight + sheenSpecularDirect + sheenSpecularIndirect;
 
 	#endif
	#ifdef USE_CLEARCOAT
		float dotNVcc = saturate( dot( geometryClearcoatNormal, geometryViewDir ) );
		vec3 Fcc = F_Schlick( material.clearcoatF0, material.clearcoatF90, dotNVcc );
		outgoingLight = outgoingLight * ( 1.0 - material.clearcoat * Fcc ) + ( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;
	#endif
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,vf=`#define TOON
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,Sf=`#define TOON
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <gradientmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_toon_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_toon_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Ef=`uniform float size;
uniform float scale;
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
#ifdef USE_POINTS_UV
	varying vec2 vUv;
	uniform mat3 uvTransform;
#endif
void main() {
	#ifdef USE_POINTS_UV
		vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	#endif
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	gl_PointSize = size;
	#ifdef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) gl_PointSize *= ( scale / - mvPosition.z );
	#endif
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <fog_vertex>
}`,Mf=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <color_pars_fragment>
#include <map_particle_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_particle_fragment>
	#include <color_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,xf=`#include <common>
#include <batching_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <shadowmap_pars_vertex>
void main() {
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,Tf=`uniform vec3 color;
uniform float opacity;
#include <common>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <logdepthbuf_pars_fragment>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
void main() {
	#include <logdepthbuf_fragment>
	gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,bf=`uniform float rotation;
uniform vec2 center;
#include <common>
#include <uv_pars_vertex>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	vec4 mvPosition = modelViewMatrix[ 3 ];
	vec2 scale = vec2( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ) );
	#ifndef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) scale *= - mvPosition.z;
	#endif
	vec2 alignedPosition = ( position.xy - ( center - vec2( 0.5 ) ) ) * scale;
	vec2 rotatedPosition;
	rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;
	rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;
	mvPosition.xy += rotatedPosition;
	gl_Position = projectionMatrix * mvPosition;
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,Af=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,Fe={alphahash_fragment:Xs,alphahash_pars_fragment:Ys,alphamap_fragment:Ks,alphamap_pars_fragment:qs,alphatest_fragment:Zs,alphatest_pars_fragment:js,aomap_fragment:Qs,aomap_pars_fragment:Js,batching_pars_vertex:$s,batching_vertex:el,begin_vertex:tl,beginnormal_vertex:nl,bsdfs:il,iridescence_fragment:al,bumpmap_pars_fragment:rl,clipping_planes_fragment:ol,clipping_planes_pars_fragment:sl,clipping_planes_pars_vertex:ll,clipping_planes_vertex:cl,color_fragment:fl,color_pars_fragment:dl,color_pars_vertex:ul,color_vertex:hl,common:pl,cube_uv_reflection_fragment:ml,defaultnormal_vertex:_l,displacementmap_pars_vertex:gl,displacementmap_vertex:vl,emissivemap_fragment:Sl,emissivemap_pars_fragment:El,colorspace_fragment:Ml,colorspace_pars_fragment:xl,envmap_fragment:Tl,envmap_common_pars_fragment:bl,envmap_pars_fragment:Al,envmap_pars_vertex:Rl,envmap_physical_pars_fragment:Fl,envmap_vertex:Cl,fog_vertex:Pl,fog_pars_vertex:wl,fog_fragment:Ll,fog_pars_fragment:Dl,gradientmap_pars_fragment:Ul,lightmap_pars_fragment:yl,lights_lambert_fragment:Il,lights_lambert_pars_fragment:Nl,lights_pars_begin:Ol,lights_toon_fragment:Bl,lights_toon_pars_fragment:Hl,lights_phong_fragment:Gl,lights_phong_pars_fragment:Vl,lights_physical_fragment:kl,lights_physical_pars_fragment:zl,lights_fragment_begin:Wl,lights_fragment_maps:Xl,lights_fragment_end:Yl,lightprobes_pars_fragment:Kl,logdepthbuf_fragment:ql,logdepthbuf_pars_fragment:Zl,logdepthbuf_pars_vertex:jl,logdepthbuf_vertex:Ql,map_fragment:Jl,map_pars_fragment:$l,map_particle_fragment:ec,map_particle_pars_fragment:tc,metalnessmap_fragment:nc,metalnessmap_pars_fragment:ic,morphinstance_vertex:ac,morphcolor_vertex:rc,morphnormal_vertex:oc,morphtarget_pars_vertex:sc,morphtarget_vertex:lc,normal_fragment_begin:cc,normal_fragment_maps:fc,normal_pars_fragment:dc,normal_pars_vertex:uc,normal_vertex:hc,normalmap_pars_fragment:pc,clearcoat_normal_fragment_begin:mc,clearcoat_normal_fragment_maps:_c,clearcoat_pars_fragment:gc,iridescence_pars_fragment:vc,opaque_fragment:Sc,packing:Ec,premultiplied_alpha_fragment:Mc,project_vertex:xc,dithering_fragment:Tc,dithering_pars_fragment:bc,roughnessmap_fragment:Ac,roughnessmap_pars_fragment:Rc,shadowmap_pars_fragment:Cc,shadowmap_pars_vertex:Pc,shadowmap_vertex:wc,shadowmask_pars_fragment:Lc,skinbase_vertex:Dc,skinning_pars_vertex:Uc,skinning_vertex:yc,skinnormal_vertex:Ic,specularmap_fragment:Nc,specularmap_pars_fragment:Oc,tonemapping_fragment:Fc,tonemapping_pars_fragment:Bc,transmission_fragment:Hc,transmission_pars_fragment:Gc,uv_pars_fragment:Vc,uv_pars_vertex:kc,uv_vertex:zc,worldpos_vertex:Wc,background_vert:Xc,background_frag:Yc,backgroundCube_vert:Kc,backgroundCube_frag:qc,cube_vert:Zc,cube_frag:jc,depth_vert:Qc,depth_frag:Jc,distance_vert:$c,distance_frag:ef,equirect_vert:tf,equirect_frag:nf,linedashed_vert:af,linedashed_frag:rf,meshbasic_vert:of,meshbasic_frag:sf,meshlambert_vert:lf,meshlambert_frag:cf,meshmatcap_vert:ff,meshmatcap_frag:df,meshnormal_vert:uf,meshnormal_frag:hf,meshphong_vert:pf,meshphong_frag:mf,meshphysical_vert:_f,meshphysical_frag:gf,meshtoon_vert:vf,meshtoon_frag:Sf,points_vert:Ef,points_frag:Mf,shadow_vert:xf,shadow_frag:Tf,sprite_vert:bf,sprite_frag:Af},ue={common:{diffuse:{value:new nt(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new ze},alphaMap:{value:null},alphaMapTransform:{value:new ze},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new ze}},envmap:{envMap:{value:null},envMapRotation:{value:new ze},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98},dfgLUT:{value:null}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new ze}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new ze}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new ze},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new ze},normalScale:{value:new tt(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new ze},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new ze}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new ze}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new ze}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new nt(16777215)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},sunLights:{value:[],properties:{direction:{},color:{}}},sunLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},sunShadowMatrix:{value:[]},sunShadowCascade:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null},probesSH:{value:null},probesMin:{value:new ye},probesMax:{value:new ye},probesResolution:{value:new ye}},points:{diffuse:{value:new nt(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new ze},alphaTest:{value:0},uvTransform:{value:new ze}},sprite:{diffuse:{value:new nt(16777215)},opacity:{value:1},center:{value:new tt(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new ze},alphaMap:{value:null},alphaMapTransform:{value:new ze},alphaTest:{value:0}}},Pt={basic:{uniforms:Ct([ue.common,ue.specularmap,ue.envmap,ue.aomap,ue.lightmap,ue.fog]),vertexShader:Fe.meshbasic_vert,fragmentShader:Fe.meshbasic_frag},lambert:{uniforms:Ct([ue.common,ue.specularmap,ue.envmap,ue.aomap,ue.lightmap,ue.emissivemap,ue.bumpmap,ue.normalmap,ue.displacementmap,ue.fog,ue.lights,{emissive:{value:new nt(0)},envMapIntensity:{value:1}}]),vertexShader:Fe.meshlambert_vert,fragmentShader:Fe.meshlambert_frag},phong:{uniforms:Ct([ue.common,ue.specularmap,ue.envmap,ue.aomap,ue.lightmap,ue.emissivemap,ue.bumpmap,ue.normalmap,ue.displacementmap,ue.fog,ue.lights,{emissive:{value:new nt(0)},specular:{value:new nt(1118481)},shininess:{value:30},envMapIntensity:{value:1}}]),vertexShader:Fe.meshphong_vert,fragmentShader:Fe.meshphong_frag},standard:{uniforms:Ct([ue.common,ue.envmap,ue.aomap,ue.lightmap,ue.emissivemap,ue.bumpmap,ue.normalmap,ue.displacementmap,ue.roughnessmap,ue.metalnessmap,ue.fog,ue.lights,{emissive:{value:new nt(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:Fe.meshphysical_vert,fragmentShader:Fe.meshphysical_frag},toon:{uniforms:Ct([ue.common,ue.aomap,ue.lightmap,ue.emissivemap,ue.bumpmap,ue.normalmap,ue.displacementmap,ue.gradientmap,ue.fog,ue.lights,{emissive:{value:new nt(0)}}]),vertexShader:Fe.meshtoon_vert,fragmentShader:Fe.meshtoon_frag},matcap:{uniforms:Ct([ue.common,ue.bumpmap,ue.normalmap,ue.displacementmap,ue.fog,{matcap:{value:null}}]),vertexShader:Fe.meshmatcap_vert,fragmentShader:Fe.meshmatcap_frag},points:{uniforms:Ct([ue.points,ue.fog]),vertexShader:Fe.points_vert,fragmentShader:Fe.points_frag},dashed:{uniforms:Ct([ue.common,ue.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:Fe.linedashed_vert,fragmentShader:Fe.linedashed_frag},depth:{uniforms:Ct([ue.common,ue.displacementmap]),vertexShader:Fe.depth_vert,fragmentShader:Fe.depth_frag},normal:{uniforms:Ct([ue.common,ue.bumpmap,ue.normalmap,ue.displacementmap,{opacity:{value:1}}]),vertexShader:Fe.meshnormal_vert,fragmentShader:Fe.meshnormal_frag},sprite:{uniforms:Ct([ue.sprite,ue.fog]),vertexShader:Fe.sprite_vert,fragmentShader:Fe.sprite_frag},background:{uniforms:{uvTransform:{value:new ze},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:Fe.background_vert,fragmentShader:Fe.background_frag},backgroundCube:{uniforms:{envMap:{value:null},backgroundBlurriness:{value:0},backgroundIntensity:{value:1},backgroundRotation:{value:new ze}},vertexShader:Fe.backgroundCube_vert,fragmentShader:Fe.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:Fe.cube_vert,fragmentShader:Fe.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:Fe.equirect_vert,fragmentShader:Fe.equirect_frag},distance:{uniforms:Ct([ue.common,ue.displacementmap,{referencePosition:{value:new ye},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:Fe.distance_vert,fragmentShader:Fe.distance_frag},shadow:{uniforms:Ct([ue.lights,ue.fog,{color:{value:new nt(0)},opacity:{value:1}}]),vertexShader:Fe.shadow_vert,fragmentShader:Fe.shadow_frag}};Pt.physical={uniforms:Ct([Pt.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new ze},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new ze},clearcoatNormalScale:{value:new tt(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new ze},dispersion:{value:0},retroreflectivity:{value:0},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new ze},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new ze},sheen:{value:0},sheenColor:{value:new nt(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new ze},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new ze},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new ze},transmissionSamplerSize:{value:new tt},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new ze},attenuationDistance:{value:0},attenuationColor:{value:new nt(0)},specularColor:{value:new nt(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new ze},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new ze},anisotropyVector:{value:new tt},anisotropyMap:{value:null},anisotropyMapTransform:{value:new ze}}]),vertexShader:Fe.meshphysical_vert,fragmentShader:Fe.meshphysical_frag};const yn={r:0,b:0,g:0},Rf=new hn,Ir=new ze;Ir.set(-1,0,0,0,1,0,0,0,1);function Cf(e,t,n,i,o,r){const l=new nt(0);let u=o===!0?0:1,T,_,I=null,P=0,m=null;function x(U){let Y=U.isScene===!0?U.background:null;if(Y&&Y.isTexture){const g=U.backgroundBlurriness>0;Y=t.get(Y,g)}return Y}function N(U){let Y=!1;const g=x(U);g===null?h(l,u):g&&g.isColor&&(h(g,1),Y=!0);const b=e.xr.getEnvironmentBlendMode();b==="additive"?n.buffers.color.setClear(0,0,0,1,r):b==="alpha-blend"&&n.buffers.color.setClear(0,0,0,0,r),(e.autoClear||Y)&&(n.buffers.depth.setTest(!0),n.buffers.depth.setMask(!0),n.buffers.color.setMask(!0),e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil))}function W(U,Y){const g=x(Y);g&&(g.isCubeTexture||g.mapping===Xn)?(_===void 0&&(_=new yt(new Ai(1,1,1),new Vt({name:"BackgroundCubeMaterial",uniforms:pi(Pt.backgroundCube.uniforms),vertexShader:Pt.backgroundCube.vertexShader,fragmentShader:Pt.backgroundCube.fragmentShader,side:Dt,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),_.geometry.deleteAttribute("normal"),_.geometry.deleteAttribute("uv"),_.onBeforeRender=function(b,S,O){this.matrixWorld.copyPosition(O.matrixWorld)},Object.defineProperty(_.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),i.update(_)),_.material.uniforms.envMap.value=g,_.material.uniforms.backgroundBlurriness.value=Y.backgroundBlurriness,_.material.uniforms.backgroundIntensity.value=Y.backgroundIntensity,_.material.uniforms.backgroundRotation.value.setFromMatrix4(Rf.makeRotationFromEuler(Y.backgroundRotation)).transpose(),g.isCubeTexture&&g.isRenderTargetTexture===!1&&_.material.uniforms.backgroundRotation.value.premultiply(Ir),_.material.toneMapped=dt.getTransfer(g.colorSpace)!==ot,(I!==g||P!==g.version||m!==e.toneMapping)&&(_.material.needsUpdate=!0,I=g,P=g.version,m=e.toneMapping),_.layers.enableAll(),U.unshift(_,_.geometry,_.material,0,0,null)):g&&g.isTexture&&(T===void 0&&(T=new yt(new pr(2,2),new Vt({name:"BackgroundMaterial",uniforms:pi(Pt.background.uniforms),vertexShader:Pt.background.vertexShader,fragmentShader:Pt.background.fragmentShader,side:Cn,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),T.geometry.deleteAttribute("normal"),Object.defineProperty(T.material,"map",{get:function(){return this.uniforms.t2D.value}}),i.update(T)),T.material.uniforms.t2D.value=g,T.material.uniforms.backgroundIntensity.value=Y.backgroundIntensity,T.material.toneMapped=dt.getTransfer(g.colorSpace)!==ot,g.matrixAutoUpdate===!0&&g.updateMatrix(),T.material.uniforms.uvTransform.value.copy(g.matrix),(I!==g||P!==g.version||m!==e.toneMapping)&&(T.material.needsUpdate=!0,I=g,P=g.version,m=e.toneMapping),T.layers.enableAll(),U.unshift(T,T.geometry,T.material,0,0,null))}function h(U,Y){U.getRGB(yn,mr(e)),n.buffers.color.setClear(yn.r,yn.g,yn.b,Y,r)}function c(){_!==void 0&&(_.geometry.dispose(),_.material.dispose(),_=void 0),T!==void 0&&(T.geometry.dispose(),T.material.dispose(),T=void 0)}return{getClearColor:function(){return l},setClearColor:function(U,Y=1){l.set(U),u=Y,h(l,u)},getClearAlpha:function(){return u},setClearAlpha:function(U){u=U,h(l,u)},render:N,addToRenderList:W,dispose:c}}function Pf(e,t){const n=e.getParameter(e.MAX_VERTEX_ATTRIBS),i={},o=m(null);let r=o,l=!1;function u(H,k,j,w,q){let $=!1;const Z=P(H,w,j,k);r!==Z&&(r=Z,_(r.object)),$=x(H,w,j,q),$&&N(H,w,j,q),q!==null&&t.update(q,e.ELEMENT_ARRAY_BUFFER),($||l)&&(l=!1,g(H,k,j,w),q!==null&&e.bindBuffer(e.ELEMENT_ARRAY_BUFFER,t.get(q).buffer))}function T(){return e.createVertexArray()}function _(H){return e.bindVertexArray(H)}function I(H){return e.deleteVertexArray(H)}function P(H,k,j,w){const q=w.wireframe===!0;let $=i[k.id];$===void 0&&($={},i[k.id]=$);const Z=H.isInstancedMesh===!0?H.id:0;let ae=$[Z];ae===void 0&&(ae={},$[Z]=ae);let Q=ae[j.id];Q===void 0&&(Q={},ae[j.id]=Q);let te=Q[q];return te===void 0&&(te=m(T()),Q[q]=te),te}function m(H){const k=[],j=[],w=[];for(let q=0;q<n;q++)k[q]=0,j[q]=0,w[q]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:k,enabledAttributes:j,attributeDivisors:w,object:H,attributes:{},index:null}}function x(H,k,j,w){const q=r.attributes,$=k.attributes;let Z=0;const ae=j.getAttributes();for(const Q in ae)if(ae[Q].location>=0){const ne=q[Q];let Ue=$[Q];if(Ue===void 0&&(Q==="instanceMatrix"&&H.instanceMatrix&&(Ue=H.instanceMatrix),Q==="instanceColor"&&H.instanceColor&&(Ue=H.instanceColor)),ne===void 0||ne.attribute!==Ue||Ue&&ne.data!==Ue.data)return!0;Z++}return r.attributesNum!==Z||r.index!==w}function N(H,k,j,w){const q={},$=k.attributes;let Z=0;const ae=j.getAttributes();for(const Q in ae)if(ae[Q].location>=0){let ne=$[Q];ne===void 0&&(Q==="instanceMatrix"&&H.instanceMatrix&&(ne=H.instanceMatrix),Q==="instanceColor"&&H.instanceColor&&(ne=H.instanceColor));const Ue={};Ue.attribute=ne,ne&&ne.data&&(Ue.data=ne.data),q[Q]=Ue,Z++}r.attributes=q,r.attributesNum=Z,r.index=w}function W(){const H=r.newAttributes;for(let k=0,j=H.length;k<j;k++)H[k]=0}function h(H){c(H,0)}function c(H,k){const j=r.newAttributes,w=r.enabledAttributes,q=r.attributeDivisors;j[H]=1,w[H]===0&&(e.enableVertexAttribArray(H),w[H]=1),q[H]!==k&&(e.vertexAttribDivisor(H,k),q[H]=k)}function U(){const H=r.newAttributes,k=r.enabledAttributes;for(let j=0,w=k.length;j<w;j++)k[j]!==H[j]&&(e.disableVertexAttribArray(j),k[j]=0)}function Y(H,k,j,w,q,$,Z){Z===!0?e.vertexAttribIPointer(H,k,j,q,$):e.vertexAttribPointer(H,k,j,w,q,$)}function g(H,k,j,w){W();const q=w.attributes,$=j.getAttributes(),Z=k.defaultAttributeValues;for(const ae in $){const Q=$[ae];if(Q.location>=0){let te=q[ae];if(te===void 0&&(ae==="instanceMatrix"&&H.instanceMatrix&&(te=H.instanceMatrix),ae==="instanceColor"&&H.instanceColor&&(te=H.instanceColor)),te!==void 0){const ne=te.normalized,Ue=te.itemSize,De=t.get(te);if(De===void 0)continue;const ft=De.buffer,Ye=De.type,Ke=De.bytesPerElement,z=Ye===e.INT||Ye===e.UNSIGNED_INT||te.gpuType===vr;if(te.isInterleavedBufferAttribute){const J=te.data,Re=J.stride,Ne=te.offset;if(J.isInstancedInterleavedBuffer){for(let Te=0;Te<Q.locationSize;Te++)c(Q.location+Te,J.meshPerAttribute);H.isInstancedMesh!==!0&&w._maxInstanceCount===void 0&&(w._maxInstanceCount=J.meshPerAttribute*J.count)}else for(let Te=0;Te<Q.locationSize;Te++)h(Q.location+Te);e.bindBuffer(e.ARRAY_BUFFER,ft);for(let Te=0;Te<Q.locationSize;Te++)Y(Q.location+Te,Ue/Q.locationSize,Ye,ne,Re*Ke,(Ne+Ue/Q.locationSize*Te)*Ke,z)}else{if(te.isInstancedBufferAttribute){for(let J=0;J<Q.locationSize;J++)c(Q.location+J,te.meshPerAttribute);H.isInstancedMesh!==!0&&w._maxInstanceCount===void 0&&(w._maxInstanceCount=te.meshPerAttribute*te.count)}else for(let J=0;J<Q.locationSize;J++)h(Q.location+J);e.bindBuffer(e.ARRAY_BUFFER,ft);for(let J=0;J<Q.locationSize;J++)Y(Q.location+J,Ue/Q.locationSize,Ye,ne,Ue*Ke,Ue/Q.locationSize*J*Ke,z)}}else if(Z!==void 0){const ne=Z[ae];if(ne!==void 0)switch(ne.length){case 2:e.vertexAttrib2fv(Q.location,ne);break;case 3:e.vertexAttrib3fv(Q.location,ne);break;case 4:e.vertexAttrib4fv(Q.location,ne);break;default:e.vertexAttrib1fv(Q.location,ne)}}}}U()}function b(){E();for(const H in i){const k=i[H];for(const j in k){const w=k[j];for(const q in w){const $=w[q];for(const Z in $)I($[Z].object),delete $[Z];delete w[q]}}delete i[H]}}function S(H){if(i[H.id]===void 0)return;const k=i[H.id];for(const j in k){const w=k[j];for(const q in w){const $=w[q];for(const Z in $)I($[Z].object),delete $[Z];delete w[q]}}delete i[H.id]}function O(H){for(const k in i){const j=i[k];for(const w in j){const q=j[w];if(q[H.id]===void 0)continue;const $=q[H.id];for(const Z in $)I($[Z].object),delete $[Z];delete q[H.id]}}}function f(H){for(const k in i){const j=i[k],w=H.isInstancedMesh===!0?H.id:0,q=j[w];if(q!==void 0){for(const $ in q){const Z=q[$];for(const ae in Z)I(Z[ae].object),delete Z[ae];delete q[$]}delete j[w],Object.keys(j).length===0&&delete i[k]}}}function E(){F(),l=!0,r!==o&&(r=o,_(r.object))}function F(){o.geometry=null,o.program=null,o.wireframe=!1}return{setup:u,reset:E,resetDefaultState:F,dispose:b,releaseStatesOfGeometry:S,releaseStatesOfObject:f,releaseStatesOfProgram:O,initAttributes:W,enableAttribute:h,disableUnusedAttributes:U}}function wf(e,t,n){let i;function o(T){i=T}function r(T,_){e.drawArrays(i,T,_),n.update(_,i,1)}function l(T,_,I){I!==0&&(e.drawArraysInstanced(i,T,_,I),n.update(_,i,I))}function u(T,_,I){if(I===0)return;t.get("WEBGL_multi_draw").multiDrawArraysWEBGL(i,T,0,_,0,I);let m=0;for(let x=0;x<I;x++)m+=_[x];n.update(m,i,1)}this.setMode=o,this.render=r,this.renderInstances=l,this.renderMultiDraw=u}function Lf(e,t,n,i){let o;function r(){if(o!==void 0)return o;if(t.has("EXT_texture_filter_anisotropic")===!0){const O=t.get("EXT_texture_filter_anisotropic");o=e.getParameter(O.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else o=0;return o}function l(O){return!(O!==zt&&i.convert(O)!==e.getParameter(e.IMPLEMENTATION_COLOR_READ_FORMAT))}function u(O){const f=O===Xt&&(t.has("EXT_color_buffer_half_float")||t.has("EXT_color_buffer_float"));return!(O!==Ht&&O!==jt&&!f&&i.convert(O)!==e.getParameter(e.IMPLEMENTATION_COLOR_READ_TYPE))}function T(O){if(O==="highp"){if(e.getShaderPrecisionFormat(e.VERTEX_SHADER,e.HIGH_FLOAT).precision>0&&e.getShaderPrecisionFormat(e.FRAGMENT_SHADER,e.HIGH_FLOAT).precision>0)return"highp";O="mediump"}return O==="mediump"&&e.getShaderPrecisionFormat(e.VERTEX_SHADER,e.MEDIUM_FLOAT).precision>0&&e.getShaderPrecisionFormat(e.FRAGMENT_SHADER,e.MEDIUM_FLOAT).precision>0?"mediump":"lowp"}let _=n.precision!==void 0?n.precision:"highp";const I=T(_);I!==_&&(je("WebGLRenderer:",_,"not supported, using",I,"instead."),_=I);const P=n.logarithmicDepthBuffer===!0,m=n.reversedDepthBuffer===!0&&t.has("EXT_clip_control");n.reversedDepthBuffer===!0&&m===!1&&je("WebGLRenderer: Unable to use reversed depth buffer due to missing EXT_clip_control extension. Fallback to default depth buffer.");const x=e.getParameter(e.MAX_TEXTURE_IMAGE_UNITS),N=e.getParameter(e.MAX_VERTEX_TEXTURE_IMAGE_UNITS),W=e.getParameter(e.MAX_TEXTURE_SIZE),h=e.getParameter(e.MAX_CUBE_MAP_TEXTURE_SIZE),c=e.getParameter(e.MAX_VERTEX_ATTRIBS),U=e.getParameter(e.MAX_VERTEX_UNIFORM_VECTORS),Y=e.getParameter(e.MAX_VARYING_VECTORS),g=e.getParameter(e.MAX_FRAGMENT_UNIFORM_VECTORS),b=e.getParameter(e.MAX_SAMPLES),S=e.getParameter(e.SAMPLES);return{isWebGL2:!0,getMaxAnisotropy:r,getMaxPrecision:T,textureFormatReadable:l,textureTypeReadable:u,precision:_,logarithmicDepthBuffer:P,reversedDepthBuffer:m,maxTextures:x,maxVertexTextures:N,maxTextureSize:W,maxCubemapSize:h,maxAttributes:c,maxVertexUniforms:U,maxVaryings:Y,maxFragmentUniforms:g,maxSamples:b,samples:S}}function Df(e){const t=this;let n=null,i=0,o=!1,r=!1;const l=new lr,u=new ze,T={value:null,needsUpdate:!1};this.uniform=T,this.numPlanes=0,this.numIntersection=0,this.init=function(P,m){const x=P.length!==0||m||i!==0||o;return o=m,i=P.length,x},this.beginShadows=function(){r=!0,I(null)},this.endShadows=function(){r=!1},this.setGlobalState=function(P,m){n=I(P,m,0)},this.setState=function(P,m,x){const N=P.clippingPlanes,W=P.clipIntersection,h=P.clipShadows,c=e.get(P);if(!o||N===null||N.length===0||r&&!h)r?I(null):_();else{const U=r?0:i,Y=U*4;let g=c.clippingState||null;T.value=g,g=I(N,m,Y,x);for(let b=0;b!==Y;++b)g[b]=n[b];c.clippingState=g,this.numIntersection=W?this.numPlanes:0,this.numPlanes+=U}};function _(){T.value!==n&&(T.value=n,T.needsUpdate=i>0),t.numPlanes=i,t.numIntersection=0}function I(P,m,x,N){const W=P!==null?P.length:0;let h=null;if(W!==0){if(h=T.value,N!==!0||h===null){const c=x+W*4,U=m.matrixWorldInverse;u.getNormalMatrix(U),(h===null||h.length<c)&&(h=new Float32Array(c));for(let Y=0,g=x;Y!==W;++Y,g+=4)l.copy(P[Y]).applyMatrix4(U,u),l.normal.toArray(h,g),h[g+3]=l.constant}T.value=h,T.needsUpdate=!0}return t.numPlanes=W,t.numIntersection=0,h}}const dn=4,Uf=6,yf=20,If=256,Sn=new sr,Da=new nt;let ai=null,ri=0,oi=0,si=!1;const Nf=new ye,Jt=new ye;class Ua{constructor(t){this._renderer=t,this._pingPongRenderTarget=null,this._lodMax=0,this._cubeSize=0,this._sizeLods=[],this._lodMeshes=[],this._backgroundBox=null,this._cubemapMaterial=null,this._equirectMaterial=null,this._blurMaterial=null,this._ggxMaterial=null}fromScene(t,n=0,i=.1,o=100,r={}){const{size:l=256,position:u=Nf}=r;ai=this._renderer.getRenderTarget(),ri=this._renderer.getActiveCubeFace(),oi=this._renderer.getActiveMipmapLevel(),si=this._renderer.xr.enabled,this._renderer.xr.enabled=!1,this._setSize(l);const T=this._allocateTargets();return T.depthBuffer=!0,this._sceneToCubeUV(t,i,o,T,u),n>0&&this._blur(T,0,0,n),this._applyPMREM(T),this._cleanup(T),T}fromEquirectangular(t,n=null){return this._fromTexture(t,n)}fromCubemap(t,n=null){return this._fromTexture(t,n)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=Na(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=Ia(),this._compileMaterial(this._equirectMaterial))}dispose(){this._dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose(),this._backgroundBox!==null&&(this._backgroundBox.geometry.dispose(),this._backgroundBox.material.dispose())}_setSize(t){this._lodMax=Math.floor(Math.log2(t)),this._cubeSize=Math.pow(2,this._lodMax)}_dispose(){this._blurMaterial!==null&&this._blurMaterial.dispose(),this._ggxMaterial!==null&&this._ggxMaterial.dispose(),this._pingPongRenderTarget!==null&&this._pingPongRenderTarget.dispose();for(let t=0;t<this._lodMeshes.length;t++)this._lodMeshes[t].geometry.dispose()}_cleanup(t){this._renderer.setRenderTarget(ai,ri,oi),this._renderer.xr.enabled=si,t.scissorTest=!1,rn(t,0,0,t.width,t.height)}_fromTexture(t,n){t.mapping===wn||t.mapping===_n?this._setSize(t.image.length===0?16:t.image[0].width||t.image[0].image.width):this._setSize(t.image.width/4),ai=this._renderer.getRenderTarget(),ri=this._renderer.getActiveCubeFace(),oi=this._renderer.getActiveMipmapLevel(),si=this._renderer.xr.enabled,this._renderer.xr.enabled=!1;const i=n||this._allocateTargets();return this._textureToCubeUV(t,i),this._applyPMREM(i),this._cleanup(i),i}_allocateTargets(){const t=3*Math.max(this._cubeSize,112),n=4*this._cubeSize,i={magFilter:Lt,minFilter:Lt,generateMipmaps:!1,type:Xt,format:zt,colorSpace:Pr,depthBuffer:!1},o=ya(t,n,i);if(this._pingPongRenderTarget===null||this._pingPongRenderTarget.width!==t||this._pingPongRenderTarget.height!==n){this._pingPongRenderTarget!==null&&this._dispose(),this._pingPongRenderTarget=ya(t,n,i);const{_lodMax:r}=this;({lodMeshes:this._lodMeshes,sizeLods:this._sizeLods}=Of(r)),this._blurMaterial=Bf(r,t,n),this._ggxMaterial=Ff(r,t,n)}return o}_compileMaterial(t){const n=new yt(new Wn,t);this._renderer.compile(n,Sn)}_sceneToCubeUV(t,n,i,o,r){const T=new Fn(90,1,n,i),_=[1,-1,1,1,1,1],I=[1,1,1,-1,-1,-1],P=this._renderer,m=P.autoClear,x=P.toneMapping;P.getClearColor(Da),P.toneMapping=Gt,P.autoClear=!1,P.state.buffers.depth.getReversed()&&(P.setRenderTarget(o),P.clearDepth(),P.setRenderTarget(null)),this._backgroundBox===null&&(this._backgroundBox=new yt(new Ai,new _s({name:"PMREM.Background",side:Dt,depthWrite:!1,depthTest:!1})));const W=this._backgroundBox,h=W.material;let c=!1;const U=t.background;U?U.isColor&&(h.color.copy(U),t.background=null,c=!0):(h.color.copy(Da),c=!0);for(let Y=0;Y<6;Y++){const g=Y%3;g===0?(T.up.set(0,_[Y],0),T.position.set(r.x,r.y,r.z),T.lookAt(r.x+I[Y],r.y,r.z)):g===1?(T.up.set(0,0,_[Y]),T.position.set(r.x,r.y,r.z),T.lookAt(r.x,r.y+I[Y],r.z)):(T.up.set(0,_[Y],0),T.position.set(r.x,r.y,r.z),T.lookAt(r.x,r.y,r.z+I[Y]));const b=this._cubeSize;rn(o,g*b,Y>2?b:0,b,b),P.setRenderTarget(o),c&&P.render(W,T),P.render(t,T)}P.toneMapping=x,P.autoClear=m,t.background=U}_textureToCubeUV(t,n){const i=this._renderer,o=t.mapping===wn||t.mapping===_n;o?(this._cubemapMaterial===null&&(this._cubemapMaterial=Na()),this._cubemapMaterial.uniforms.flipEnvMap.value=t.isRenderTargetTexture===!1?-1:1):this._equirectMaterial===null&&(this._equirectMaterial=Ia());const r=o?this._cubemapMaterial:this._equirectMaterial,l=this._lodMeshes[0];l.material=r;const u=r.uniforms;u.envMap.value=t;const T=this._cubeSize;rn(n,0,0,3*T,2*T),i.setRenderTarget(n),i.render(l,Sn)}_applyPMREM(t){const n=this._renderer,i=n.autoClear;n.autoClear=!1;const o=this._lodMeshes.length;for(let r=1;r<o;r++)this._applyGGXFilter(t,r-1,r);n.autoClear=i}_applyGGXFilter(t,n,i){const o=this._renderer,r=this._pingPongRenderTarget,l=this._ggxMaterial,u=this._lodMeshes[i];u.material=l;const T=l.uniforms,_=i/(this._lodMeshes.length-1),I=n/(this._lodMeshes.length-1),P=Math.sqrt(_*_-I*I),m=_*1.25,x=P*m,{_lodMax:N}=this,W=this._sizeLods[i],h=3*W*(i>N-dn?i-N+dn:0),c=4*(this._cubeSize-W);T.envMap.value=t.texture,T.roughness.value=x,T.mipInt.value=N-n,rn(r,h,c,3*W,2*W),o.setRenderTarget(r),o.render(u,Sn),T.envMap.value=r.texture,T.roughness.value=0,T.mipInt.value=N-i,rn(t,h,c,3*W,2*W),o.setRenderTarget(t),o.render(u,Sn)}_blur(t,n,i,o){const r=this._pingPongRenderTarget,l=Math.min(o,Math.PI)/Math.SQRT2;this._blurPass(t,r,n,i,l),this._blurPass(r,t,i,i,l)}_blurPass(t,n,i,o,r){const l=this._renderer,u=this._blurMaterial,T=this._lodMeshes[o];T.material=u;const _=u.uniforms;_.envMap.value=t.texture,_.sigma.value=r,_.mipInt.value=this._lodMax-i;const I=this._sizeLods[o],P=3*I*(o>this._lodMax-dn?o-this._lodMax+dn:0),m=4*(this._cubeSize-I);rn(n,P,m,3*I,2*I),l.setRenderTarget(n),l.render(T,Sn)}}function Of(e){const t=[],n=[];let i=e;const o=e-dn+1+Uf;for(let r=0;r<o;r++){const l=Math.pow(2,i);t.push(l);const u=1/(l-2),T=-u,_=1+u,I=[T,T,_,T,_,_,T,T,_,_,T,_],P=6,m=6,x=3,N=new Float32Array(x*m*P),W=new Float32Array(x*m*P);for(let c=0;c<P;c++){const U=c%3*2/3-1,Y=c>2?0:-1,g=[U,Y,0,U+2/3,Y,0,U+2/3,Y+1,0,U,Y,0,U+2/3,Y+1,0,U,Y+1,0];N.set(g,x*m*c);for(let b=0;b<m;b++){const S=I[b*2]*2-1,O=I[b*2+1]*2-1;c===0?Jt.set(1,O,S):c===1?Jt.set(-S,1,-O):c===2?Jt.set(-S,O,1):c===3?Jt.set(-1,O,-S):c===4?Jt.set(-S,-1,O):Jt.set(S,O,-1),Jt.toArray(W,(c*m+b)*x)}}const h=new Wn;h.setAttribute("position",new hi(N,x)),h.setAttribute("outputDirection",new hi(W,x)),n.push(new yt(h,null)),i>dn&&i--}return{lodMeshes:n,sizeLods:t}}function ya(e,t,n){const i=new Nt(e,t,n);return i.texture.mapping=Xn,i.texture.name="PMREM.cubeUv",i.scissorTest=!0,i}function rn(e,t,n,i,o){e.viewport.set(t,n,i,o),e.scissor.set(t,n,i,o)}function Ff(e,t,n){return new Vt({name:"PMREMGGXConvolution",defines:{GGX_SAMPLES:If,CUBEUV_TEXEL_WIDTH:1/t,CUBEUV_TEXEL_HEIGHT:1/n,CUBEUV_MAX_MIP:`${e}.0`},uniforms:{envMap:{value:null},roughness:{value:0},mipInt:{value:0}},vertexShader:Yn(),fragmentShader:`

			precision highp float;
			precision highp int;

			varying vec3 vOutputDirection;

			uniform sampler2D envMap;
			uniform float roughness;
			uniform float mipInt;

			#define ENVMAP_TYPE_CUBE_UV
			#include <cube_uv_reflection_fragment>

			#define PI 3.14159265359

			// Van der Corput radical inverse
			float radicalInverse_VdC(uint bits) {
				bits = (bits << 16u) | (bits >> 16u);
				bits = ((bits & 0x55555555u) << 1u) | ((bits & 0xAAAAAAAAu) >> 1u);
				bits = ((bits & 0x33333333u) << 2u) | ((bits & 0xCCCCCCCCu) >> 2u);
				bits = ((bits & 0x0F0F0F0Fu) << 4u) | ((bits & 0xF0F0F0F0u) >> 4u);
				bits = ((bits & 0x00FF00FFu) << 8u) | ((bits & 0xFF00FF00u) >> 8u);
				return float(bits) * 2.3283064365386963e-10; // / 0x100000000
			}

			// Hammersley sequence
			vec2 hammersley(uint i, uint N) {
				return vec2(float(i) / float(N), radicalInverse_VdC(i));
			}

			// GGX VNDF importance sampling (Eric Heitz 2018)
			// "Sampling the GGX Distribution of Visible Normals"
			// https://jcgt.org/published/0007/04/01/
			vec3 importanceSampleGGX_VNDF(vec2 Xi, vec3 V, float roughness) {
				float alpha = roughness * roughness;

				// Section 4.1: Orthonormal basis
				vec3 T1 = vec3(1.0, 0.0, 0.0);
				vec3 T2 = cross(V, T1);

				// Section 4.2: Parameterization of projected area
				float r = sqrt(Xi.x);
				float phi = 2.0 * PI * Xi.y;
				float t1 = r * cos(phi);
				float t2 = r * sin(phi);
				float s = 0.5 * (1.0 + V.z);
				t2 = (1.0 - s) * sqrt(1.0 - t1 * t1) + s * t2;

				// Section 4.3: Reprojection onto hemisphere
				vec3 Nh = t1 * T1 + t2 * T2 + sqrt(max(0.0, 1.0 - t1 * t1 - t2 * t2)) * V;

				// Section 3.4: Transform back to ellipsoid configuration
				return normalize(vec3(alpha * Nh.x, alpha * Nh.y, max(0.0, Nh.z)));
			}

			void main() {
				vec3 N = normalize(vOutputDirection);
				vec3 V = N; // Assume view direction equals normal for pre-filtering

				vec3 prefilteredColor = vec3(0.0);
				float totalWeight = 0.0;

				// For very low roughness, just sample the environment directly
				if (roughness < 0.001) {
					gl_FragColor = vec4(bilinearCubeUV(envMap, N, mipInt), 1.0);
					return;
				}

				// Tangent space basis for VNDF sampling
				vec3 up = abs(N.z) < 0.999 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
				vec3 tangent = normalize(cross(up, N));
				vec3 bitangent = cross(N, tangent);

				for(uint i = 0u; i < uint(GGX_SAMPLES); i++) {
					vec2 Xi = hammersley(i, uint(GGX_SAMPLES));

					// For PMREM, V = N, so in tangent space V is always (0, 0, 1)
					vec3 H_tangent = importanceSampleGGX_VNDF(Xi, vec3(0.0, 0.0, 1.0), roughness);

					// Transform H back to world space
					vec3 H = normalize(tangent * H_tangent.x + bitangent * H_tangent.y + N * H_tangent.z);
					vec3 L = normalize(2.0 * dot(V, H) * H - V);

					float NdotL = max(dot(N, L), 0.0);

					if(NdotL > 0.0) {
						// Sample environment at fixed mip level
						// VNDF importance sampling handles the distribution filtering
						vec3 sampleColor = bilinearCubeUV(envMap, L, mipInt);

						// Weight by NdotL for the split-sum approximation
						// VNDF PDF naturally accounts for the visible microfacet distribution
						prefilteredColor += sampleColor * NdotL;
						totalWeight += NdotL;
					}
				}

				if (totalWeight > 0.0) {
					prefilteredColor = prefilteredColor / totalWeight;
				}

				gl_FragColor = vec4(prefilteredColor, 1.0);
			}
		`,blending:Wt,depthTest:!1,depthWrite:!1})}function Bf(e,t,n){return new Vt({name:"SphericalGaussianBlur",defines:{SAMPLES:yf,CUBEUV_TEXEL_WIDTH:1/t,CUBEUV_TEXEL_HEIGHT:1/n,CUBEUV_MAX_MIP:`${e}.0`},uniforms:{envMap:{value:null},sigma:{value:0},mipInt:{value:0}},vertexShader:Yn(),fragmentShader:`

			precision highp float;
			precision highp int;

			varying vec3 vOutputDirection;

			uniform sampler2D envMap;
			uniform float sigma;
			uniform float mipInt;

			#define ENVMAP_TYPE_CUBE_UV
			#include <cube_uv_reflection_fragment>

			#define PI 3.14159265359
			#define GOLDEN_ANGLE 2.39996322973

			void main() {

				if ( sigma == 0.0 ) {

					gl_FragColor = vec4( bilinearCubeUV( envMap, vOutputDirection, mipInt ), 1.0 );
					return;

				}

				vec3 outputDirection = normalize( vOutputDirection );

				vec3 up = abs( outputDirection.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
				vec3 tangent = normalize( cross( up, outputDirection ) );
				vec3 bitangent = cross( outputDirection, tangent );

				// Truncate the kernel at three standard deviations or at the antipode.
				float thetaMax = min( 3.0 * sigma, PI );
				float truncation = 1.0 - exp( - 0.5 * thetaMax * thetaMax / ( sigma * sigma ) );

				vec3 accumColor = vec3( 0.0 );
				float accumWeight = 0.0;

				for ( int i = 0; i < SAMPLES; i ++ ) {

					// Stratified inverse-CDF sampling of the Gaussian, placed on a golden-angle spiral.
					float stratum = ( float( i ) + 0.5 ) / float( SAMPLES );
					float theta = sigma * sqrt( - 2.0 * log( 1.0 - stratum * truncation ) );
					float phi = float( i ) * GOLDEN_ANGLE;

					vec3 offset = cos( phi ) * tangent + sin( phi ) * bitangent;
					vec3 sampleDirection = cos( theta ) * outputDirection + sin( theta ) * offset;

					// Correct the planar sample density to solid angle.
					float weight = sin( theta ) / theta;

					accumColor += weight * bilinearCubeUV( envMap, sampleDirection, mipInt );
					accumWeight += weight;

				}

				gl_FragColor = vec4( accumColor / accumWeight, 1.0 );

			}
		`,blending:Wt,depthTest:!1,depthWrite:!1})}function Ia(){return new Vt({name:"EquirectangularToCubeUV",uniforms:{envMap:{value:null}},vertexShader:Yn(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			varying vec3 vOutputDirection;

			uniform sampler2D envMap;

			#include <common>

			void main() {

				vec3 outputDirection = normalize( vOutputDirection );
				vec2 uv = equirectUv( outputDirection );

				gl_FragColor = vec4( texture2D ( envMap, uv ).rgb, 1.0 );

			}
		`,blending:Wt,depthTest:!1,depthWrite:!1})}function Na(){return new Vt({name:"CubemapToCubeUV",uniforms:{envMap:{value:null},flipEnvMap:{value:-1}},vertexShader:Yn(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			uniform float flipEnvMap;

			varying vec3 vOutputDirection;

			uniform samplerCube envMap;

			void main() {

				gl_FragColor = textureCube( envMap, vec3( flipEnvMap * vOutputDirection.x, vOutputDirection.yz ) );

			}
		`,blending:Wt,depthTest:!1,depthWrite:!1})}function Yn(){return`

		precision mediump float;
		precision mediump int;

		attribute vec3 outputDirection;

		varying vec3 vOutputDirection;

		void main() {

			vOutputDirection = outputDirection;
			gl_Position = vec4( position, 1.0 );

		}
	`}class Nr extends Nt{constructor(t=1,n={}){super(t,t,n),this.isWebGLCubeRenderTarget=!0;const i={width:t,height:t,depth:1},o=[i,i,i,i,i,i];this.texture=new _r(o),this._setTextureOptions(n),this.texture.isRenderTargetTexture=!0}fromEquirectangularTexture(t,n){this.texture.type=n.type,this.texture.colorSpace=n.colorSpace,this.texture.generateMipmaps=n.generateMipmaps,this.texture.minFilter=n.minFilter,this.texture.magFilter=n.magFilter;const i={uniforms:{tEquirect:{value:null}},vertexShader:`

				varying vec3 vWorldDirection;

				vec3 transformDirection( in vec3 dir, in mat4 matrix ) {

					return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );

				}

				void main() {

					vWorldDirection = transformDirection( position, modelMatrix );

					#include <begin_vertex>
					#include <project_vertex>

				}
			`,fragmentShader:`

				uniform sampler2D tEquirect;

				varying vec3 vWorldDirection;

				#include <common>

				void main() {

					vec3 direction = normalize( vWorldDirection );

					vec2 sampleUV = equirectUv( direction );

					gl_FragColor = texture2D( tEquirect, sampleUV );

				}
			`},o=new Ai(5,5,5),r=new Vt({name:"CubemapFromEquirect",uniforms:pi(i.uniforms),vertexShader:i.vertexShader,fragmentShader:i.fragmentShader,side:Dt,blending:Wt});r.uniforms.tEquirect.value=n;const l=new yt(o,r),u=n.minFilter;return n.minFilter===ln&&(n.minFilter=Lt),new rs(1,10,this).update(t,l),n.minFilter=u,l.geometry.dispose(),l.material.dispose(),this}clear(t,n=!0,i=!0,o=!0){const r=t.getRenderTarget();for(let l=0;l<6;l++)t.setRenderTarget(this,l),t.clear(n,i,o);t.setRenderTarget(r)}}function Hf(e){let t=new WeakMap,n=new WeakMap,i=null;function o(m,x=!1){return m==null?null:x?l(m):r(m)}function r(m){if(m&&m.isTexture){const x=m.mapping;if(x===ni||x===ii)if(t.has(m)){const N=t.get(m).texture;return u(N,m.mapping)}else{const N=m.image;if(N&&N.height>0){const W=new Nr(N.height);return W.fromEquirectangularTexture(e,m),t.set(m,W),m.addEventListener("dispose",_),u(W.texture,m.mapping)}else return null}}return m}function l(m){if(m&&m.isTexture){const x=m.mapping,N=x===ni||x===ii,W=x===wn||x===_n;if(N||W){let h=n.get(m);const c=h!==void 0?h.texture.pmremVersion:0;if(m.isRenderTargetTexture&&m.pmremVersion!==c)return i===null&&(i=new Ua(e)),h=N?i.fromEquirectangular(m,h):i.fromCubemap(m,h),h.texture.pmremVersion=m.pmremVersion,n.set(m,h),h.texture;if(h!==void 0)return h.texture;{const U=m.image;return N&&U&&U.height>0||W&&U&&T(U)?(i===null&&(i=new Ua(e)),h=N?i.fromEquirectangular(m):i.fromCubemap(m),h.texture.pmremVersion=m.pmremVersion,n.set(m,h),m.addEventListener("dispose",I),h.texture):null}}}return m}function u(m,x){return x===ni?m.mapping=wn:x===ii&&(m.mapping=_n),m}function T(m){let x=0;const N=6;for(let W=0;W<N;W++)m[W]!==void 0&&x++;return x===N}function _(m){const x=m.target;x.removeEventListener("dispose",_);const N=t.get(x);N!==void 0&&(t.delete(x),N.dispose())}function I(m){const x=m.target;x.removeEventListener("dispose",I);const N=n.get(x);N!==void 0&&(n.delete(x),N.dispose())}function P(){t=new WeakMap,n=new WeakMap,i!==null&&(i.dispose(),i=null)}return{get:o,dispose:P}}function Gf(e){const t={};function n(i){if(t[i]!==void 0)return t[i];const o=e.getExtension(i);return t[i]=o,o}return{has:function(i){return n(i)!==null},init:function(){n("EXT_color_buffer_float"),n("WEBGL_clip_cull_distance"),n("OES_texture_float_linear"),n("EXT_color_buffer_half_float"),n("WEBGL_multisampled_render_to_texture"),n("WEBGL_render_shared_exponent")},get:function(i){const o=n(i);return o===null&&Ko("WebGLRenderer: "+i+" extension not supported."),o}}}function Vf(e,t,n,i){const o={},r=new WeakMap;function l(P){const m=P.target;m.index!==null&&t.remove(m.index);for(const N in m.attributes)t.remove(m.attributes[N]);m.removeEventListener("dispose",l),delete o[m.id];const x=r.get(m);x&&(t.remove(x),r.delete(m)),i.releaseStatesOfGeometry(m),m.isInstancedBufferGeometry===!0&&delete m._maxInstanceCount,n.memory.geometries--}function u(P,m){return o[m.id]===!0||(m.addEventListener("dispose",l),o[m.id]=!0,n.memory.geometries++),m}function T(P){const m=P.attributes;for(const x in m)t.update(m[x],e.ARRAY_BUFFER)}function _(P){const m=[],x=P.index,N=P.attributes.position;let W=0;if(N===void 0)return;if(x!==null){const U=x.array;W=x.version;for(let Y=0,g=U.length;Y<g;Y+=3){const b=U[Y+0],S=U[Y+1],O=U[Y+2];m.push(b,S,S,O,O,b)}}else{const U=N.array;W=N.version;for(let Y=0,g=U.length/3-1;Y<g;Y+=3){const b=Y+0,S=Y+1,O=Y+2;m.push(b,S,S,O,O,b)}}const h=new(N.count>=65535?ps:ms)(m,1);h.version=W;const c=r.get(P);c&&t.remove(c),r.set(P,h)}function I(P){const m=r.get(P);if(m){const x=P.index;x!==null&&m.version<x.version&&_(P)}else _(P);return r.get(P)}return{get:u,update:T,getWireframeAttribute:I}}function kf(e,t,n){let i;function o(P){i=P}let r,l;function u(P){r=P.type,l=P.bytesPerElement}function T(P,m){e.drawElements(i,m,r,P*l),n.update(m,i,1)}function _(P,m,x){x!==0&&(e.drawElementsInstanced(i,m,r,P*l,x),n.update(m,i,x))}function I(P,m,x){if(x===0)return;t.get("WEBGL_multi_draw").multiDrawElementsWEBGL(i,m,0,r,P,0,x);let W=0;for(let h=0;h<x;h++)W+=m[h];n.update(W,i,1)}this.setMode=o,this.setIndex=u,this.render=T,this.renderInstances=_,this.renderMultiDraw=I}function zf(e){const t={geometries:0,textures:0},n={frame:0,calls:0,triangles:0,points:0,lines:0};function i(r,l,u){switch(n.calls++,l){case e.TRIANGLES:n.triangles+=u*(r/3);break;case e.LINES:n.lines+=u*(r/2);break;case e.LINE_STRIP:n.lines+=u*(r-1);break;case e.LINE_LOOP:n.lines+=u*r;break;case e.POINTS:n.points+=u*r;break;default:ct("WebGLInfo: Unknown draw mode:",l);break}}function o(){n.calls=0,n.triangles=0,n.points=0,n.lines=0}return{memory:t,render:n,programs:null,autoReset:!0,reset:o,update:i}}function Wf(e,t,n){const i=new WeakMap,o=new wt;function r(l,u,T){const _=l.morphTargetInfluences,I=u.morphAttributes.position||u.morphAttributes.normal||u.morphAttributes.color,P=I!==void 0?I.length:0;let m=i.get(u);if(m===void 0||m.count!==P){let E=function(){O.dispose(),i.delete(u),u.removeEventListener("dispose",E)};m!==void 0&&m.texture.dispose();const x=u.morphAttributes.position!==void 0,N=u.morphAttributes.normal!==void 0,W=u.morphAttributes.color!==void 0,h=u.morphAttributes.position||[],c=u.morphAttributes.normal||[],U=u.morphAttributes.color||[];let Y=0;x===!0&&(Y=1),N===!0&&(Y=2),W===!0&&(Y=3);let g=u.attributes.position.count*Y,b=1;g>t.maxTextureSize&&(b=Math.ceil(g/t.maxTextureSize),g=t.maxTextureSize);const S=new Float32Array(g*b*4*P),O=new Sr(S,g,b,P);O.type=jt,O.needsUpdate=!0;const f=Y*4;for(let F=0;F<P;F++){const H=h[F],k=c[F],j=U[F],w=g*b*4*F;for(let q=0;q<H.count;q++){const $=q*f;x===!0&&(o.fromBufferAttribute(H,q),S[w+$+0]=o.x,S[w+$+1]=o.y,S[w+$+2]=o.z,S[w+$+3]=0),N===!0&&(o.fromBufferAttribute(k,q),S[w+$+4]=o.x,S[w+$+5]=o.y,S[w+$+6]=o.z,S[w+$+7]=0),W===!0&&(o.fromBufferAttribute(j,q),S[w+$+8]=o.x,S[w+$+9]=o.y,S[w+$+10]=o.z,S[w+$+11]=j.itemSize===4?o.w:1)}}m={count:P,texture:O,size:new tt(g,b)},i.set(u,m),u.addEventListener("dispose",E)}if(l.isInstancedMesh===!0&&l.morphTexture!==null)T.getUniforms().setValue(e,"morphTexture",l.morphTexture,n);else{let x=0;for(let W=0;W<_.length;W++)x+=_[W];const N=u.morphTargetsRelative?1:1-x;T.getUniforms().setValue(e,"morphTargetBaseInfluence",N),T.getUniforms().setValue(e,"morphTargetInfluences",_)}T.getUniforms().setValue(e,"morphTargetsTexture",m.texture,n),T.getUniforms().setValue(e,"morphTargetsTextureSize",m.size)}return{update:r}}function Xf(e,t,n,i,o){let r=new WeakMap;function l(_){const I=o.render.frame,P=_.geometry,m=t.get(_,P);if(r.get(m)!==I&&(t.update(m),r.set(m,I)),_.isInstancedMesh&&(_.hasEventListener("dispose",T)===!1&&_.addEventListener("dispose",T),r.get(_)!==I&&(n.update(_.instanceMatrix,e.ARRAY_BUFFER),_.instanceColor!==null&&n.update(_.instanceColor,e.ARRAY_BUFFER),r.set(_,I))),_.isSkinnedMesh){const x=_.skeleton;r.get(x)!==I&&(x.update(),r.set(x,I))}return m}function u(){r=new WeakMap}function T(_){const I=_.target;I.removeEventListener("dispose",T),i.releaseStatesOfObject(I),n.remove(I.instanceMatrix),I.instanceColor!==null&&n.remove(I.instanceColor)}return{update:l,dispose:u}}const Yf={[Cr]:"LINEAR_TONE_MAPPING",[Rr]:"REINHARD_TONE_MAPPING",[Ar]:"CINEON_TONE_MAPPING",[br]:"ACES_FILMIC_TONE_MAPPING",[Tr]:"AGX_TONE_MAPPING",[xr]:"NEUTRAL_TONE_MAPPING",[Mr]:"CUSTOM_TONE_MAPPING"};function Kf(e,t,n,i,o,r){const l=new Nt(t,n,{type:e,depthBuffer:o,stencilBuffer:r,samples:i?4:0,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,resolveDepthBuffer:!1,resolveStencilBuffer:!1});let u=null,T=null;const _=new Wn;_.setAttribute("position",new zi([-1,3,0,-1,-1,0,3,-1,0],3)),_.setAttribute("uv",new zi([0,2,0,0,2,0],2));const I=new ko({uniforms:{tDiffuse:{value:null}},vertexShader:`
			precision highp float;

			uniform mat4 modelViewMatrix;
			uniform mat4 projectionMatrix;

			attribute vec3 position;
			attribute vec2 uv;

			varying vec2 vUv;

			void main() {
				vUv = uv;
				gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
			}`,fragmentShader:`
			precision highp float;

			uniform sampler2D tDiffuse;

			varying vec2 vUv;

			#include <tonemapping_pars_fragment>
			#include <colorspace_pars_fragment>

			void main() {
				gl_FragColor = texture2D( tDiffuse, vUv );

				#ifdef LINEAR_TONE_MAPPING
					gl_FragColor.rgb = LinearToneMapping( gl_FragColor.rgb );
				#elif defined( REINHARD_TONE_MAPPING )
					gl_FragColor.rgb = ReinhardToneMapping( gl_FragColor.rgb );
				#elif defined( CINEON_TONE_MAPPING )
					gl_FragColor.rgb = CineonToneMapping( gl_FragColor.rgb );
				#elif defined( ACES_FILMIC_TONE_MAPPING )
					gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );
				#elif defined( AGX_TONE_MAPPING )
					gl_FragColor.rgb = AgXToneMapping( gl_FragColor.rgb );
				#elif defined( NEUTRAL_TONE_MAPPING )
					gl_FragColor.rgb = NeutralToneMapping( gl_FragColor.rgb );
				#elif defined( CUSTOM_TONE_MAPPING )
					gl_FragColor.rgb = CustomToneMapping( gl_FragColor.rgb );
				#endif

				#ifdef SRGB_TRANSFER
					gl_FragColor = sRGBTransferOETF( gl_FragColor );
				#endif
			}`,depthTest:!1,depthWrite:!1}),P=new yt(_,I),m=new sr(-1,1,1,-1,0,1);let x=null,N=null,W=!1,h,c=null,U=[],Y=!1;this.setSize=function(g,b){l.setSize(g,b),u!==null&&u.setSize(g,b),T!==null&&T.setSize(g,b);for(let S=0;S<U.length;S++){const O=U[S];O.setSize&&O.setSize(g,b)}},this.setEffects=function(g){U=g,Y=U.length>0&&U[0].isRenderPass===!0;const b=l.width,S=l.height;U.length>0&&u===null&&(u=new Nt(b,S,{type:Xt,depthBuffer:!1,stencilBuffer:!1}),T=new Nt(b,S,{type:Xt,depthBuffer:!1,stencilBuffer:!1}));for(let O=0;O<U.length;O++){const f=U[O];f.setSize&&f.setSize(b,S)}},this.begin=function(g,b){if(W||g.toneMapping===Gt&&U.length===0)return!1;if(c=b,b!==null){const S=b.width,O=b.height;(l.width!==S||l.height!==O)&&this.setSize(S,O)}return Y===!1&&g.setRenderTarget(l),h=g.toneMapping,g.toneMapping=Gt,!0},this.hasRenderPass=function(){return Y},this.end=function(g,b){g.toneMapping=h,W=!0;let S=l,O=u;for(let f=0;f<U.length;f++){const E=U[f];E.enabled!==!1&&(E.render(g,O,S,b),E.needsSwap!==!1&&(S=O,O=O===u?T:u))}if(x!==g.outputColorSpace||N!==g.toneMapping){x=g.outputColorSpace,N=g.toneMapping,I.defines={},dt.getTransfer(x)===ot&&(I.defines.SRGB_TRANSFER="");const f=Yf[N];f&&(I.defines[f]=""),I.needsUpdate=!0}I.uniforms.tDiffuse.value=S.texture,g.setRenderTarget(c),g.render(P,m),c=null,W=!1},this.isCompositing=function(){return W},this.dispose=function(){l.dispose(),u!==null&&u.dispose(),T!==null&&T.dispose(),_.dispose(),I.dispose()}}const Or=new xs,vi=new Vn(1,1),Fr=new Sr,Br=new Ms,Hr=new _r,Oa=[],Fa=[],Ba=new Float32Array(16),Ha=new Float32Array(9),Ga=new Float32Array(4);function gn(e,t,n){const i=e[0];if(i<=0||i>0)return e;const o=t*n;let r=Oa[o];if(r===void 0&&(r=new Float32Array(o),Oa[o]=r),t!==0){i.toArray(r,0);for(let l=1,u=0;l!==t;++l)u+=n,e[l].toArray(r,u)}return r}function vt(e,t){if(e.length!==t.length)return!1;for(let n=0,i=e.length;n<i;n++)if(e[n]!==t[n])return!1;return!0}function St(e,t){for(let n=0,i=t.length;n<i;n++)e[n]=t[n]}function Kn(e,t){let n=Fa[t];n===void 0&&(n=new Int32Array(t),Fa[t]=n);for(let i=0;i!==t;++i)n[i]=e.allocateTextureUnit();return n}function qf(e,t){const n=this.cache;n[0]!==t&&(e.uniform1f(this.addr,t),n[0]=t)}function Zf(e,t){const n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y)&&(e.uniform2f(this.addr,t.x,t.y),n[0]=t.x,n[1]=t.y);else{if(vt(n,t))return;e.uniform2fv(this.addr,t),St(n,t)}}function jf(e,t){const n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z)&&(e.uniform3f(this.addr,t.x,t.y,t.z),n[0]=t.x,n[1]=t.y,n[2]=t.z);else if(t.r!==void 0)(n[0]!==t.r||n[1]!==t.g||n[2]!==t.b)&&(e.uniform3f(this.addr,t.r,t.g,t.b),n[0]=t.r,n[1]=t.g,n[2]=t.b);else{if(vt(n,t))return;e.uniform3fv(this.addr,t),St(n,t)}}function Qf(e,t){const n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z||n[3]!==t.w)&&(e.uniform4f(this.addr,t.x,t.y,t.z,t.w),n[0]=t.x,n[1]=t.y,n[2]=t.z,n[3]=t.w);else{if(vt(n,t))return;e.uniform4fv(this.addr,t),St(n,t)}}function Jf(e,t){const n=this.cache,i=t.elements;if(i===void 0){if(vt(n,t))return;e.uniformMatrix2fv(this.addr,!1,t),St(n,t)}else{if(vt(n,i))return;Ga.set(i),e.uniformMatrix2fv(this.addr,!1,Ga),St(n,i)}}function $f(e,t){const n=this.cache,i=t.elements;if(i===void 0){if(vt(n,t))return;e.uniformMatrix3fv(this.addr,!1,t),St(n,t)}else{if(vt(n,i))return;Ha.set(i),e.uniformMatrix3fv(this.addr,!1,Ha),St(n,i)}}function ed(e,t){const n=this.cache,i=t.elements;if(i===void 0){if(vt(n,t))return;e.uniformMatrix4fv(this.addr,!1,t),St(n,t)}else{if(vt(n,i))return;Ba.set(i),e.uniformMatrix4fv(this.addr,!1,Ba),St(n,i)}}function td(e,t){const n=this.cache;n[0]!==t&&(e.uniform1i(this.addr,t),n[0]=t)}function nd(e,t){const n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y)&&(e.uniform2i(this.addr,t.x,t.y),n[0]=t.x,n[1]=t.y);else{if(vt(n,t))return;e.uniform2iv(this.addr,t),St(n,t)}}function id(e,t){const n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z)&&(e.uniform3i(this.addr,t.x,t.y,t.z),n[0]=t.x,n[1]=t.y,n[2]=t.z);else{if(vt(n,t))return;e.uniform3iv(this.addr,t),St(n,t)}}function ad(e,t){const n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z||n[3]!==t.w)&&(e.uniform4i(this.addr,t.x,t.y,t.z,t.w),n[0]=t.x,n[1]=t.y,n[2]=t.z,n[3]=t.w);else{if(vt(n,t))return;e.uniform4iv(this.addr,t),St(n,t)}}function rd(e,t){const n=this.cache;n[0]!==t&&(e.uniform1ui(this.addr,t),n[0]=t)}function od(e,t){const n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y)&&(e.uniform2ui(this.addr,t.x,t.y),n[0]=t.x,n[1]=t.y);else{if(vt(n,t))return;e.uniform2uiv(this.addr,t),St(n,t)}}function sd(e,t){const n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z)&&(e.uniform3ui(this.addr,t.x,t.y,t.z),n[0]=t.x,n[1]=t.y,n[2]=t.z);else{if(vt(n,t))return;e.uniform3uiv(this.addr,t),St(n,t)}}function ld(e,t){const n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z||n[3]!==t.w)&&(e.uniform4ui(this.addr,t.x,t.y,t.z,t.w),n[0]=t.x,n[1]=t.y,n[2]=t.z,n[3]=t.w);else{if(vt(n,t))return;e.uniform4uiv(this.addr,t),St(n,t)}}function cd(e,t,n){const i=this.cache,o=n.allocateTextureUnit();i[0]!==o&&(e.uniform1i(this.addr,o),i[0]=o);let r;this.type===e.SAMPLER_2D_SHADOW?(vi.compareFunction=n.isReversedDepthBuffer()?xi:Ti,r=vi):r=Or,n.setTexture2D(t||r,o)}function fd(e,t,n){const i=this.cache,o=n.allocateTextureUnit();i[0]!==o&&(e.uniform1i(this.addr,o),i[0]=o),n.setTexture3D(t||Br,o)}function dd(e,t,n){const i=this.cache,o=n.allocateTextureUnit();i[0]!==o&&(e.uniform1i(this.addr,o),i[0]=o),n.setTextureCube(t||Hr,o)}function ud(e,t,n){const i=this.cache,o=n.allocateTextureUnit();i[0]!==o&&(e.uniform1i(this.addr,o),i[0]=o),n.setTexture2DArray(t||Fr,o)}function hd(e){switch(e){case 5126:return qf;case 35664:return Zf;case 35665:return jf;case 35666:return Qf;case 35674:return Jf;case 35675:return $f;case 35676:return ed;case 5124:case 35670:return td;case 35667:case 35671:return nd;case 35668:case 35672:return id;case 35669:case 35673:return ad;case 5125:return rd;case 36294:return od;case 36295:return sd;case 36296:return ld;case 35678:case 36198:case 36298:case 36306:case 35682:return cd;case 35679:case 36299:case 36307:return fd;case 35680:case 36300:case 36308:case 36293:return dd;case 36289:case 36303:case 36311:case 36292:return ud}}function pd(e,t){e.uniform1fv(this.addr,t)}function md(e,t){const n=gn(t,this.size,2);e.uniform2fv(this.addr,n)}function _d(e,t){const n=gn(t,this.size,3);e.uniform3fv(this.addr,n)}function gd(e,t){const n=gn(t,this.size,4);e.uniform4fv(this.addr,n)}function vd(e,t){const n=gn(t,this.size,4);e.uniformMatrix2fv(this.addr,!1,n)}function Sd(e,t){const n=gn(t,this.size,9);e.uniformMatrix3fv(this.addr,!1,n)}function Ed(e,t){const n=gn(t,this.size,16);e.uniformMatrix4fv(this.addr,!1,n)}function Md(e,t){e.uniform1iv(this.addr,t)}function xd(e,t){e.uniform2iv(this.addr,t)}function Td(e,t){e.uniform3iv(this.addr,t)}function bd(e,t){e.uniform4iv(this.addr,t)}function Ad(e,t){e.uniform1uiv(this.addr,t)}function Rd(e,t){e.uniform2uiv(this.addr,t)}function Cd(e,t){e.uniform3uiv(this.addr,t)}function Pd(e,t){e.uniform4uiv(this.addr,t)}function wd(e,t,n){const i=this.cache,o=t.length,r=Kn(n,o);vt(i,r)||(e.uniform1iv(this.addr,r),St(i,r));let l;this.type===e.SAMPLER_2D_SHADOW?l=vi:l=Or;for(let u=0;u!==o;++u)n.setTexture2D(t[u]||l,r[u])}function Ld(e,t,n){const i=this.cache,o=t.length,r=Kn(n,o);vt(i,r)||(e.uniform1iv(this.addr,r),St(i,r));for(let l=0;l!==o;++l)n.setTexture3D(t[l]||Br,r[l])}function Dd(e,t,n){const i=this.cache,o=t.length,r=Kn(n,o);vt(i,r)||(e.uniform1iv(this.addr,r),St(i,r));for(let l=0;l!==o;++l)n.setTextureCube(t[l]||Hr,r[l])}function Ud(e,t,n){const i=this.cache,o=t.length,r=Kn(n,o);vt(i,r)||(e.uniform1iv(this.addr,r),St(i,r));for(let l=0;l!==o;++l)n.setTexture2DArray(t[l]||Fr,r[l])}function yd(e){switch(e){case 5126:return pd;case 35664:return md;case 35665:return _d;case 35666:return gd;case 35674:return vd;case 35675:return Sd;case 35676:return Ed;case 5124:case 35670:return Md;case 35667:case 35671:return xd;case 35668:case 35672:return Td;case 35669:case 35673:return bd;case 5125:return Ad;case 36294:return Rd;case 36295:return Cd;case 36296:return Pd;case 35678:case 36198:case 36298:case 36306:case 35682:return wd;case 35679:case 36299:case 36307:return Ld;case 35680:case 36300:case 36308:case 36293:return Dd;case 36289:case 36303:case 36311:case 36292:return Ud}}class Id{constructor(t,n,i){this.id=t,this.addr=i,this.cache=[],this.type=n.type,this.setValue=hd(n.type)}}class Nd{constructor(t,n,i){this.id=t,this.addr=i,this.cache=[],this.type=n.type,this.size=n.size,this.setValue=yd(n.type)}}class Od{constructor(t){this.id=t,this.seq=[],this.map={}}setValue(t,n,i){const o=this.seq;for(let r=0,l=o.length;r!==l;++r){const u=o[r];u.setValue(t,n[u.id],i)}}}const li=/(\w+)(\])?(\[|\.)?/g;function Va(e,t){e.seq.push(t),e.map[t.id]=t}function Fd(e,t,n){const i=e.name,o=i.length;for(li.lastIndex=0;;){const r=li.exec(i),l=li.lastIndex;let u=r[1];const T=r[2]==="]",_=r[3];if(T&&(u=u|0),_===void 0||_==="["&&l+2===o){Va(n,_===void 0?new Id(u,e,t):new Nd(u,e,t));break}else{let P=n.map[u];P===void 0&&(P=new Od(u),Va(n,P)),n=P}}}class Hn{constructor(t,n){this.seq=[],this.map={};const i=t.getProgramParameter(n,t.ACTIVE_UNIFORMS);for(let l=0;l<i;++l){const u=t.getActiveUniform(n,l),T=t.getUniformLocation(n,u.name);Fd(u,T,this)}const o=[],r=[];for(const l of this.seq)l.type===t.SAMPLER_2D_SHADOW||l.type===t.SAMPLER_CUBE_SHADOW||l.type===t.SAMPLER_2D_ARRAY_SHADOW?o.push(l):r.push(l);o.length>0&&(this.seq=o.concat(r))}setValue(t,n,i,o){const r=this.map[n];r!==void 0&&r.setValue(t,i,o)}setOptional(t,n,i){const o=n[i];o!==void 0&&this.setValue(t,i,o)}static upload(t,n,i,o){for(let r=0,l=n.length;r!==l;++r){const u=n[r],T=i[u.id];T.needsUpdate!==!1&&u.setValue(t,T.value,o)}}static seqWithValue(t,n){const i=[];for(let o=0,r=t.length;o!==r;++o){const l=t[o];l.id in n&&i.push(l)}return i}}function ka(e,t,n){const i=e.createShader(t);return e.shaderSource(i,n),e.compileShader(i),i}const Bd=37297;let Hd=0;function Gd(e,t){const n=e.split(`
`),i=[],o=Math.max(t-6,0),r=Math.min(t+6,n.length);for(let l=o;l<r;l++){const u=l+1;i.push(`${u===t?">":" "} ${u}: ${n[l]}`)}return i.join(`
`)}const za=new ze;function Vd(e){dt._getMatrix(za,dt.workingColorSpace,e);const t=`mat3( ${za.elements.map(n=>n.toFixed(4))} )`;switch(dt.getTransfer(e)){case Er:return[t,"LinearTransferOETF"];case ot:return[t,"sRGBTransferOETF"];default:return je("WebGLProgram: Unsupported color space: ",e),[t,"LinearTransferOETF"]}}function Wa(e,t,n){const i=e.getShaderParameter(t,e.COMPILE_STATUS),r=(e.getShaderInfoLog(t)||"").trim();if(i&&r==="")return"";const l=/ERROR: 0:(\d+)/.exec(r);if(l){const u=parseInt(l[1]);return n.toUpperCase()+`

`+r+`

`+Gd(e.getShaderSource(t),u)}else return r}function kd(e,t){const n=Vd(t);return[`vec4 ${e}( vec4 value ) {`,`	return ${n[1]}( vec4( value.rgb * ${n[0]}, value.a ) );`,"}"].join(`
`)}const zd={[Cr]:"Linear",[Rr]:"Reinhard",[Ar]:"Cineon",[br]:"ACESFilmic",[Tr]:"AgX",[xr]:"Neutral",[Mr]:"Custom"};function Wd(e,t){const n=zd[t];return n===void 0?(je("WebGLProgram: Unsupported toneMapping:",t),"vec3 "+e+"( vec3 color ) { return LinearToneMapping( color ); }"):"vec3 "+e+"( vec3 color ) { return "+n+"ToneMapping( color ); }"}const In=new ye;function Xd(){dt.getLuminanceCoefficients(In);const e=In.x.toFixed(4),t=In.y.toFixed(4),n=In.z.toFixed(4);return["float luminance( const in vec3 rgb ) {",`	const vec3 weights = vec3( ${e}, ${t}, ${n} );`,"	return dot( weights, rgb );","}"].join(`
`)}function Yd(e){return[e.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":"",e.extensionMultiDraw?"#extension GL_ANGLE_multi_draw : require":""].filter(bn).join(`
`)}function Kd(e){const t=[];for(const n in e){const i=e[n];i!==!1&&t.push("#define "+n+" "+i)}return t.join(`
`)}function qd(e,t){const n={},i=e.getProgramParameter(t,e.ACTIVE_ATTRIBUTES);for(let o=0;o<i;o++){const r=e.getActiveAttrib(t,o),l=r.name;let u=1;r.type===e.FLOAT_MAT2&&(u=2),r.type===e.FLOAT_MAT3&&(u=3),r.type===e.FLOAT_MAT4&&(u=4),n[l]={type:r.type,location:e.getAttribLocation(t,l),locationSize:u}}return n}function bn(e){return e!==""}function Xa(e,t){const n=t.numSpotLightShadows+t.numSpotLightMaps-t.numSpotLightShadowsWithMaps;return e.replace(/NUM_SUN_LIGHTS/g,t.numSunLights).replace(/NUM_DIR_LIGHTS/g,t.numDirLights).replace(/NUM_SPOT_LIGHTS/g,t.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,t.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,n).replace(/NUM_RECT_AREA_LIGHTS/g,t.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,t.numPointLights).replace(/NUM_HEMI_LIGHTS/g,t.numHemiLights).replace(/NUM_SUN_LIGHT_SHADOWS/g,t.numSunLightShadows).replace(/NUM_DIR_LIGHT_SHADOWS/g,t.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,t.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,t.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,t.numPointLightShadows)}function Ya(e,t){return e.replace(/NUM_CLIPPING_PLANES/g,t.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,t.numClippingPlanes-t.numClipIntersection)}const Zd=/^[ \t]*#include +<([\w\d./]+)>/gm;function Si(e){return e.replace(Zd,Qd)}const jd=new Map;function Qd(e,t){let n=Fe[t];if(n===void 0){const i=jd.get(t);if(i!==void 0)n=Fe[i],je('WebGLRenderer: Shader chunk "%s" has been deprecated. Use "%s" instead.',t,i);else throw new Error("THREE.WebGLProgram: Can not resolve #include <"+t+">")}return Si(n)}const Jd=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function Ka(e){return e.replace(Jd,$d)}function $d(e,t,n,i){let o="";for(let r=parseInt(t);r<parseInt(n);r++)o+=i.replace(/\[\s*i\s*\]/g,"[ "+r+" ]").replace(/UNROLLED_LOOP_INDEX/g,r);return o}function qa(e){let t=`precision ${e.precision} float;
	precision ${e.precision} int;
	precision ${e.precision} sampler2D;
	precision ${e.precision} samplerCube;
	precision ${e.precision} sampler3D;
	precision ${e.precision} sampler2DArray;
	precision ${e.precision} sampler2DShadow;
	precision ${e.precision} samplerCubeShadow;
	precision ${e.precision} sampler2DArrayShadow;
	precision ${e.precision} isampler2D;
	precision ${e.precision} isampler3D;
	precision ${e.precision} isamplerCube;
	precision ${e.precision} isampler2DArray;
	precision ${e.precision} usampler2D;
	precision ${e.precision} usampler3D;
	precision ${e.precision} usamplerCube;
	precision ${e.precision} usampler2DArray;
	`;return e.precision==="highp"?t+=`
#define HIGH_PRECISION`:e.precision==="mediump"?t+=`
#define MEDIUM_PRECISION`:e.precision==="lowp"&&(t+=`
#define LOW_PRECISION`),t}const eu={[On]:"SHADOWMAP_TYPE_PCF",[Tn]:"SHADOWMAP_TYPE_VSM"};function tu(e){return eu[e.shadowMapType]||"SHADOWMAP_TYPE_BASIC"}const nu={[wn]:"ENVMAP_TYPE_CUBE",[_n]:"ENVMAP_TYPE_CUBE",[Xn]:"ENVMAP_TYPE_CUBE_UV"};function iu(e){return e.envMap===!1?"ENVMAP_TYPE_CUBE":nu[e.envMapMode]||"ENVMAP_TYPE_CUBE"}const au={[_n]:"ENVMAP_MODE_REFRACTION"};function ru(e){return e.envMap===!1?"ENVMAP_MODE_REFLECTION":au[e.envMapMode]||"ENVMAP_MODE_REFLECTION"}const ou={[Es]:"ENVMAP_BLENDING_MULTIPLY",[Ss]:"ENVMAP_BLENDING_MIX",[vs]:"ENVMAP_BLENDING_ADD"};function su(e){return e.envMap===!1?"ENVMAP_BLENDING_NONE":ou[e.combine]||"ENVMAP_BLENDING_NONE"}function lu(e){const t=e.envMapCubeUVHeight;if(t===null)return null;const n=Math.log2(t)-2,i=1/t;return{texelWidth:1/(3*Math.max(Math.pow(2,n),112)),texelHeight:i,maxMip:n}}function cu(e,t,n,i){const o=e.getContext(),r=n.defines;let l=n.vertexShader,u=n.fragmentShader;const T=tu(n),_=iu(n),I=ru(n),P=su(n),m=lu(n),x=Yd(n),N=Kd(r),W=o.createProgram();let h,c,U=n.glslVersion?"#version "+n.glslVersion+`
`:"";n.isRawShaderMaterial?(h=["#define SHADER_TYPE "+n.shaderType,"#define SHADER_NAME "+n.shaderName,N].filter(bn).join(`
`),h.length>0&&(h+=`
`),c=["#define SHADER_TYPE "+n.shaderType,"#define SHADER_NAME "+n.shaderName,N].filter(bn).join(`
`),c.length>0&&(c+=`
`)):(h=[qa(n),"#define SHADER_TYPE "+n.shaderType,"#define SHADER_NAME "+n.shaderName,N,n.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",n.batching?"#define USE_BATCHING":"",n.batchingColor?"#define USE_BATCHING_COLOR":"",n.instancing?"#define USE_INSTANCING":"",n.instancingColor?"#define USE_INSTANCING_COLOR":"",n.instancingMorph?"#define USE_INSTANCING_MORPH":"",n.useFog&&n.fog?"#define USE_FOG":"",n.useFog&&n.fogExp2?"#define FOG_EXP2":"",n.map?"#define USE_MAP":"",n.envMap?"#define USE_ENVMAP":"",n.envMap?"#define "+I:"",n.lightMap?"#define USE_LIGHTMAP":"",n.aoMap?"#define USE_AOMAP":"",n.bumpMap?"#define USE_BUMPMAP":"",n.normalMap?"#define USE_NORMALMAP":"",n.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",n.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",n.displacementMap?"#define USE_DISPLACEMENTMAP":"",n.emissiveMap?"#define USE_EMISSIVEMAP":"",n.anisotropy?"#define USE_ANISOTROPY":"",n.anisotropyMap?"#define USE_ANISOTROPYMAP":"",n.clearcoatMap?"#define USE_CLEARCOATMAP":"",n.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",n.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",n.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",n.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",n.specularMap?"#define USE_SPECULARMAP":"",n.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",n.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",n.roughnessMap?"#define USE_ROUGHNESSMAP":"",n.metalnessMap?"#define USE_METALNESSMAP":"",n.alphaMap?"#define USE_ALPHAMAP":"",n.alphaHash?"#define USE_ALPHAHASH":"",n.transmission?"#define USE_TRANSMISSION":"",n.transmissionMap?"#define USE_TRANSMISSIONMAP":"",n.thicknessMap?"#define USE_THICKNESSMAP":"",n.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",n.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",n.mapUv?"#define MAP_UV "+n.mapUv:"",n.alphaMapUv?"#define ALPHAMAP_UV "+n.alphaMapUv:"",n.lightMapUv?"#define LIGHTMAP_UV "+n.lightMapUv:"",n.aoMapUv?"#define AOMAP_UV "+n.aoMapUv:"",n.emissiveMapUv?"#define EMISSIVEMAP_UV "+n.emissiveMapUv:"",n.bumpMapUv?"#define BUMPMAP_UV "+n.bumpMapUv:"",n.normalMapUv?"#define NORMALMAP_UV "+n.normalMapUv:"",n.displacementMapUv?"#define DISPLACEMENTMAP_UV "+n.displacementMapUv:"",n.metalnessMapUv?"#define METALNESSMAP_UV "+n.metalnessMapUv:"",n.roughnessMapUv?"#define ROUGHNESSMAP_UV "+n.roughnessMapUv:"",n.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+n.anisotropyMapUv:"",n.clearcoatMapUv?"#define CLEARCOATMAP_UV "+n.clearcoatMapUv:"",n.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+n.clearcoatNormalMapUv:"",n.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+n.clearcoatRoughnessMapUv:"",n.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+n.iridescenceMapUv:"",n.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+n.iridescenceThicknessMapUv:"",n.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+n.sheenColorMapUv:"",n.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+n.sheenRoughnessMapUv:"",n.specularMapUv?"#define SPECULARMAP_UV "+n.specularMapUv:"",n.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+n.specularColorMapUv:"",n.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+n.specularIntensityMapUv:"",n.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+n.transmissionMapUv:"",n.thicknessMapUv?"#define THICKNESSMAP_UV "+n.thicknessMapUv:"",n.vertexTangents&&n.flatShading===!1?"#define USE_TANGENT":"",n.vertexNormals?"#define HAS_NORMAL":"",n.vertexColors?"#define USE_COLOR":"",n.vertexAlphas?"#define USE_COLOR_ALPHA":"",n.vertexUv1s?"#define USE_UV1":"",n.vertexUv2s?"#define USE_UV2":"",n.vertexUv3s?"#define USE_UV3":"",n.pointsUvs?"#define USE_POINTS_UV":"",n.flatShading?"#define FLAT_SHADED":"",n.skinning?"#define USE_SKINNING":"",n.morphTargets?"#define USE_MORPHTARGETS":"",n.morphNormals&&n.flatShading===!1?"#define USE_MORPHNORMALS":"",n.morphColors?"#define USE_MORPHCOLORS":"",n.morphTargetsCount>0?"#define MORPHTARGETS_TEXTURE_STRIDE "+n.morphTextureStride:"",n.morphTargetsCount>0?"#define MORPHTARGETS_COUNT "+n.morphTargetsCount:"",n.doubleSided?"#define DOUBLE_SIDED":"",n.flipSided?"#define FLIP_SIDED":"",n.shadowMapEnabled?"#define USE_SHADOWMAP":"",n.shadowMapEnabled?"#define "+T:"",n.sizeAttenuation?"#define USE_SIZEATTENUATION":"",n.numLightProbes>0?"#define USE_LIGHT_PROBES":"",n.logarithmicDepthBuffer?"#define USE_LOGARITHMIC_DEPTH_BUFFER":"",n.reversedDepthBuffer?"#define USE_REVERSED_DEPTH_BUFFER":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","	attribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","	attribute vec3 instanceColor;","#endif","#ifdef USE_INSTANCING_MORPH","	uniform sampler2D morphTexture;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","	attribute vec2 uv1;","#endif","#ifdef USE_UV2","	attribute vec2 uv2;","#endif","#ifdef USE_UV3","	attribute vec2 uv3;","#endif","#ifdef USE_TANGENT","	attribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","	attribute vec4 color;","#elif defined( USE_COLOR )","	attribute vec3 color;","#endif","#ifdef USE_SKINNING","	attribute vec4 skinIndex;","	attribute vec4 skinWeight;","#endif",`
`].filter(bn).join(`
`),c=[qa(n),"#define SHADER_TYPE "+n.shaderType,"#define SHADER_NAME "+n.shaderName,N,n.useFog&&n.fog?"#define USE_FOG":"",n.useFog&&n.fogExp2?"#define FOG_EXP2":"",n.alphaToCoverage?"#define ALPHA_TO_COVERAGE":"",n.map?"#define USE_MAP":"",n.matcap?"#define USE_MATCAP":"",n.envMap?"#define USE_ENVMAP":"",n.envMap?"#define "+_:"",n.envMap?"#define "+I:"",n.envMap?"#define "+P:"",m?"#define CUBEUV_TEXEL_WIDTH "+m.texelWidth:"",m?"#define CUBEUV_TEXEL_HEIGHT "+m.texelHeight:"",m?"#define CUBEUV_MAX_MIP "+m.maxMip+".0":"",n.lightMap?"#define USE_LIGHTMAP":"",n.aoMap?"#define USE_AOMAP":"",n.bumpMap?"#define USE_BUMPMAP":"",n.normalMap?"#define USE_NORMALMAP":"",n.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",n.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",n.packedNormalMap?"#define USE_PACKED_NORMALMAP":"",n.emissiveMap?"#define USE_EMISSIVEMAP":"",n.anisotropy?"#define USE_ANISOTROPY":"",n.anisotropyMap?"#define USE_ANISOTROPYMAP":"",n.clearcoat?"#define USE_CLEARCOAT":"",n.clearcoatMap?"#define USE_CLEARCOATMAP":"",n.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",n.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",n.dispersion?"#define USE_DISPERSION":"",n.retroreflection?"#define USE_RETROREFLECTION":"",n.iridescence?"#define USE_IRIDESCENCE":"",n.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",n.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",n.specularMap?"#define USE_SPECULARMAP":"",n.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",n.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",n.roughnessMap?"#define USE_ROUGHNESSMAP":"",n.metalnessMap?"#define USE_METALNESSMAP":"",n.alphaMap?"#define USE_ALPHAMAP":"",n.alphaTest?"#define USE_ALPHATEST":"",n.alphaHash?"#define USE_ALPHAHASH":"",n.sheen?"#define USE_SHEEN":"",n.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",n.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",n.transmission?"#define USE_TRANSMISSION":"",n.transmissionMap?"#define USE_TRANSMISSIONMAP":"",n.thicknessMap?"#define USE_THICKNESSMAP":"",n.vertexTangents&&n.flatShading===!1?"#define USE_TANGENT":"",n.vertexColors||n.instancingColor?"#define USE_COLOR":"",n.vertexAlphas||n.batchingColor?"#define USE_COLOR_ALPHA":"",n.vertexUv1s?"#define USE_UV1":"",n.vertexUv2s?"#define USE_UV2":"",n.vertexUv3s?"#define USE_UV3":"",n.pointsUvs?"#define USE_POINTS_UV":"",n.gradientMap?"#define USE_GRADIENTMAP":"",n.flatShading?"#define FLAT_SHADED":"",n.doubleSided?"#define DOUBLE_SIDED":"",n.flipSided?"#define FLIP_SIDED":"",n.shadowMapEnabled?"#define USE_SHADOWMAP":"",n.shadowMapEnabled?"#define "+T:"",n.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",n.numLightProbes>0?"#define USE_LIGHT_PROBES":"",n.numLightProbeGrids>0?"#define USE_LIGHT_PROBES_GRID":"",n.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",n.decodeVideoTextureEmissive?"#define DECODE_VIDEO_TEXTURE_EMISSIVE":"",n.logarithmicDepthBuffer?"#define USE_LOGARITHMIC_DEPTH_BUFFER":"",n.reversedDepthBuffer?"#define USE_REVERSED_DEPTH_BUFFER":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",n.toneMapping!==Gt?"#define TONE_MAPPING":"",n.toneMapping!==Gt?Fe.tonemapping_pars_fragment:"",n.toneMapping!==Gt?Wd("toneMapping",n.toneMapping):"",n.dithering?"#define DITHERING":"",n.opaque?"#define OPAQUE":"",Fe.colorspace_pars_fragment,kd("linearToOutputTexel",n.outputColorSpace),Xd(),n.useDepthPacking?"#define DEPTH_PACKING "+n.depthPacking:"",`
`].filter(bn).join(`
`)),l=Si(l),l=Xa(l,n),l=Ya(l,n),u=Si(u),u=Xa(u,n),u=Ya(u,n),l=Ka(l),u=Ka(u),n.isRawShaderMaterial!==!0&&(U=`#version 300 es
`,h=[x,"#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+h,c=["#define varying in",n.glslVersion===Ra?"":"layout(location = 0) out highp vec4 pc_fragColor;",n.glslVersion===Ra?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+c);const Y=U+h+l,g=U+c+u,b=ka(o,o.VERTEX_SHADER,Y),S=ka(o,o.FRAGMENT_SHADER,g);o.attachShader(W,b),o.attachShader(W,S),n.index0AttributeName!==void 0?o.bindAttribLocation(W,0,n.index0AttributeName):n.hasPositionAttribute===!0&&o.bindAttribLocation(W,0,"position"),o.linkProgram(W);function O(H){if(e.debug.checkShaderErrors){const k=o.getProgramInfoLog(W)||"",j=o.getShaderInfoLog(b)||"",w=o.getShaderInfoLog(S)||"",q=k.trim(),$=j.trim(),Z=w.trim();let ae=!0,Q=!0;if(o.getProgramParameter(W,o.LINK_STATUS)===!1)if(ae=!1,typeof e.debug.onShaderError=="function")e.debug.onShaderError(o,W,b,S);else{const te=Wa(o,b,"vertex"),ne=Wa(o,S,"fragment");ct("WebGLProgram: Shader Error "+o.getError()+" - VALIDATE_STATUS "+o.getProgramParameter(W,o.VALIDATE_STATUS)+`

Material Name: `+H.name+`
Material Type: `+H.type+`

Program Info Log: `+q+`
`+te+`
`+ne)}else q!==""?je("WebGLProgram: Program Info Log:",q):($===""||Z==="")&&(Q=!1);Q&&(H.diagnostics={runnable:ae,programLog:q,vertexShader:{log:$,prefix:h},fragmentShader:{log:Z,prefix:c}})}o.deleteShader(b),o.deleteShader(S),f=new Hn(o,W),E=qd(o,W)}let f;this.getUniforms=function(){return f===void 0&&O(this),f};let E;this.getAttributes=function(){return E===void 0&&O(this),E};let F=n.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return F===!1&&(F=o.getProgramParameter(W,Bd)),F},this.destroy=function(){i.releaseStatesOfProgram(this),o.deleteProgram(W),this.program=void 0},this.type=n.shaderType,this.name=n.shaderName,this.id=Hd++,this.cacheKey=t,this.usedTimes=1,this.program=W,this.vertexShader=b,this.fragmentShader=S,this}let fu=0;class du{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(t,n,i){const o=this._getShaderCacheForMaterial(t);return o.has(n)===!1&&(o.add(n),n.usedTimes++),o.has(i)===!1&&(o.add(i),i.usedTimes++),this}remove(t){const n=this.materialCache.get(t);for(const i of n)i.usedTimes--,i.usedTimes===0&&this.shaderCache.delete(i.code);return this.materialCache.delete(t),this}getVertexShaderStage(t){return this._getShaderStage(t.vertexShader)}getFragmentShaderStage(t){return this._getShaderStage(t.fragmentShader)}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(t){const n=this.materialCache;let i=n.get(t);return i===void 0&&(i=new Set,n.set(t,i)),i}_getShaderStage(t){const n=this.shaderCache;let i=n.get(t);return i===void 0&&(i=new uu(t),n.set(t,i)),i}}class uu{constructor(t){this.id=fu++,this.code=t,this.usedTimes=0}}function hu(e){return e===pn||e===mi||e===_i}function pu(e,t,n,i,o,r){const l=new hs,u=new du,T=new Set,_=[],I=new Map,P=i.logarithmicDepthBuffer;let m=i.precision;const x={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distance",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function N(f){return T.add(f),f===0?"uv":`uv${f}`}function W(f,E,F,H,k,j){const w=H.fog,q=k.geometry,$=f.isMeshStandardMaterial||f.isMeshLambertMaterial||f.isMeshPhongMaterial?H.environment:null,Z=f.isMeshStandardMaterial||f.isMeshLambertMaterial&&!f.envMap||f.isMeshPhongMaterial&&!f.envMap,ae=t.get(f.envMap||$,Z),Q=ae&&ae.mapping===Xn?ae.image.height:null,te=x[f.type];f.precision!==null&&(m=i.getMaxPrecision(f.precision),m!==f.precision&&je("WebGLProgram.getParameters:",f.precision,"not supported, using",m,"instead."));const ne=q.morphAttributes.position||q.morphAttributes.normal||q.morphAttributes.color,Ue=ne!==void 0?ne.length:0;let De=0;q.morphAttributes.position!==void 0&&(De=1),q.morphAttributes.normal!==void 0&&(De=2),q.morphAttributes.color!==void 0&&(De=3);let ft,Ye,Ke,z;if(te){const at=Pt[te];ft=at.vertexShader,Ye=at.fragmentShader}else{ft=f.vertexShader,Ye=f.fragmentShader;const at=u.getVertexShaderStage(f),qe=u.getFragmentShaderStage(f);u.update(f,at,qe),Ke=at.id,z=qe.id}const J=e.getRenderTarget(),Re=e.state.buffers.depth.getReversed(),Ne=k.isInstancedMesh===!0,Te=k.isBatchedMesh===!0,Ve=!!f.map,ht=!!f.matcap,Be=!!ae,ke=!!f.aoMap,Je=!!f.lightMap,He=!!f.bumpMap&&f.wireframe===!1,it=!!f.normalMap,mt=!!f.displacementMap,Tt=!!f.emissiveMap,st=!!f.metalnessMap,ut=!!f.roughnessMap,R=f.anisotropy>0,Et=f.clearcoat>0,Xe=f.dispersion>0,p=f.retroreflectivity>0,a=f.iridescence>0,C=f.sheen>0,y=f.transmission>0,G=R&&!!f.anisotropyMap,ie=Et&&!!f.clearcoatMap,se=Et&&!!f.clearcoatNormalMap,V=Et&&!!f.clearcoatRoughnessMap,K=a&&!!f.iridescenceMap,le=a&&!!f.iridescenceThicknessMap,Ce=C&&!!f.sheenColorMap,ge=C&&!!f.sheenRoughnessMap,ce=!!f.specularMap,Pe=!!f.specularColorMap,Le=!!f.specularIntensityMap,Ie=y&&!!f.transmissionMap,A=y&&!!f.thicknessMap,fe=!!f.gradientMap,X=!!f.alphaMap,de=f.alphaTest>0,Se=!!f.alphaHash,ee=!!f.extensions;let d=Gt;f.toneMapped&&(J===null||J.isXRRenderTarget===!0)&&(d=e.toneMapping);const v={shaderID:te,shaderType:f.type,shaderName:f.name,vertexShader:ft,fragmentShader:Ye,defines:f.defines,customVertexShaderID:Ke,customFragmentShaderID:z,isRawShaderMaterial:f.isRawShaderMaterial===!0,glslVersion:f.glslVersion,precision:m,batching:Te,batchingColor:Te&&k._colorsTexture!==null,instancing:Ne,instancingColor:Ne&&k.instanceColor!==null,instancingMorph:Ne&&k.morphTexture!==null,outputColorSpace:J===null?e.outputColorSpace:J.isXRRenderTarget===!0?J.texture.colorSpace:dt.workingColorSpace,alphaToCoverage:!!f.alphaToCoverage,map:Ve,matcap:ht,envMap:Be,envMapMode:Be&&ae.mapping,envMapCubeUVHeight:Q,aoMap:ke,lightMap:Je,bumpMap:He,normalMap:it,displacementMap:mt,emissiveMap:Tt,normalMapObjectSpace:it&&f.normalMapType===as,normalMapTangentSpace:it&&f.normalMapType===qi,packedNormalMap:it&&f.normalMapType===qi&&hu(f.normalMap.format),metalnessMap:st,roughnessMap:ut,anisotropy:R,anisotropyMap:G,clearcoat:Et,clearcoatMap:ie,clearcoatNormalMap:se,clearcoatRoughnessMap:V,dispersion:Xe,retroreflection:p,iridescence:a,iridescenceMap:K,iridescenceThicknessMap:le,sheen:C,sheenColorMap:Ce,sheenRoughnessMap:ge,specularMap:ce,specularColorMap:Pe,specularIntensityMap:Le,transmission:y,transmissionMap:Ie,thicknessMap:A,gradientMap:fe,opaque:f.transparent===!1&&f.blending===Bn&&f.alphaToCoverage===!1,alphaMap:X,alphaTest:de,alphaHash:Se,combine:f.combine,mapUv:Ve&&N(f.map.channel),aoMapUv:ke&&N(f.aoMap.channel),lightMapUv:Je&&N(f.lightMap.channel),bumpMapUv:He&&N(f.bumpMap.channel),normalMapUv:it&&N(f.normalMap.channel),displacementMapUv:mt&&N(f.displacementMap.channel),emissiveMapUv:Tt&&N(f.emissiveMap.channel),metalnessMapUv:st&&N(f.metalnessMap.channel),roughnessMapUv:ut&&N(f.roughnessMap.channel),anisotropyMapUv:G&&N(f.anisotropyMap.channel),clearcoatMapUv:ie&&N(f.clearcoatMap.channel),clearcoatNormalMapUv:se&&N(f.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:V&&N(f.clearcoatRoughnessMap.channel),iridescenceMapUv:K&&N(f.iridescenceMap.channel),iridescenceThicknessMapUv:le&&N(f.iridescenceThicknessMap.channel),sheenColorMapUv:Ce&&N(f.sheenColorMap.channel),sheenRoughnessMapUv:ge&&N(f.sheenRoughnessMap.channel),specularMapUv:ce&&N(f.specularMap.channel),specularColorMapUv:Pe&&N(f.specularColorMap.channel),specularIntensityMapUv:Le&&N(f.specularIntensityMap.channel),transmissionMapUv:Ie&&N(f.transmissionMap.channel),thicknessMapUv:A&&N(f.thicknessMap.channel),alphaMapUv:X&&N(f.alphaMap.channel),vertexTangents:!!q.attributes.tangent&&(it||R),vertexNormals:!!q.attributes.normal,vertexColors:f.vertexColors,vertexAlphas:f.vertexColors===!0&&!!q.attributes.color&&q.attributes.color.itemSize===4,pointsUvs:k.isPoints===!0&&!!q.attributes.uv&&(Ve||X),fog:!!w,useFog:f.fog===!0,fogExp2:!!w&&w.isFogExp2,flatShading:f.wireframe===!1&&(f.flatShading===!0||q.attributes.normal===void 0&&it===!1&&(f.isMeshLambertMaterial||f.isMeshPhongMaterial||f.isMeshStandardMaterial||f.isMeshPhysicalMaterial)),sizeAttenuation:f.sizeAttenuation===!0,logarithmicDepthBuffer:P,reversedDepthBuffer:Re,skinning:k.isSkinnedMesh===!0,hasPositionAttribute:q.attributes.position!==void 0,morphTargets:q.morphAttributes.position!==void 0,morphNormals:q.morphAttributes.normal!==void 0,morphColors:q.morphAttributes.color!==void 0,morphTargetsCount:Ue,morphTextureStride:De,numSunLights:E.sun.length,numDirLights:E.directional.length,numPointLights:E.point.length,numSpotLights:E.spot.length,numSpotLightMaps:E.spotLightMap.length,numRectAreaLights:E.rectArea.length,numHemiLights:E.hemi.length,numSunLightShadows:E.sunShadowMap.length,numDirLightShadows:E.directionalShadowMap.length,numPointLightShadows:E.pointShadowMap.length,numSpotLightShadows:E.spotShadowMap.length,numSpotLightShadowsWithMaps:E.numSpotLightShadowsWithMaps,numLightProbes:E.numLightProbes,numLightProbeGrids:j.length,numClippingPlanes:r.numPlanes,numClipIntersection:r.numIntersection,dithering:f.dithering,shadowMapEnabled:e.shadowMap.enabled&&F.length>0,shadowMapType:e.shadowMap.type,toneMapping:d,decodeVideoTexture:Ve&&f.map.isVideoTexture===!0&&dt.getTransfer(f.map.colorSpace)===ot,decodeVideoTextureEmissive:Tt&&f.emissiveMap.isVideoTexture===!0&&dt.getTransfer(f.emissiveMap.colorSpace)===ot,premultipliedAlpha:f.premultipliedAlpha,doubleSided:f.side===kt,flipSided:f.side===Dt,useDepthPacking:f.depthPacking>=0,depthPacking:f.depthPacking||0,index0AttributeName:f.index0AttributeName,extensionClipCullDistance:ee&&f.extensions.clipCullDistance===!0&&n.has("WEBGL_clip_cull_distance"),extensionMultiDraw:(ee&&f.extensions.multiDraw===!0||Te)&&n.has("WEBGL_multi_draw"),rendererExtensionParallelShaderCompile:n.has("KHR_parallel_shader_compile"),customProgramCacheKey:f.customProgramCacheKey()};return v.vertexUv1s=T.has(1),v.vertexUv2s=T.has(2),v.vertexUv3s=T.has(3),T.clear(),v}function h(f){const E=[];if(f.shaderID?E.push(f.shaderID):(E.push(f.customVertexShaderID),E.push(f.customFragmentShaderID)),f.defines!==void 0)for(const F in f.defines)E.push(F),E.push(f.defines[F]);return f.isRawShaderMaterial===!1&&(c(E,f),U(E,f),E.push(e.outputColorSpace)),E.push(f.customProgramCacheKey),E.join()}function c(f,E){f.push(E.precision),f.push(E.outputColorSpace),f.push(E.envMapMode),f.push(E.envMapCubeUVHeight),f.push(E.mapUv),f.push(E.alphaMapUv),f.push(E.lightMapUv),f.push(E.aoMapUv),f.push(E.bumpMapUv),f.push(E.normalMapUv),f.push(E.displacementMapUv),f.push(E.emissiveMapUv),f.push(E.metalnessMapUv),f.push(E.roughnessMapUv),f.push(E.anisotropyMapUv),f.push(E.clearcoatMapUv),f.push(E.clearcoatNormalMapUv),f.push(E.clearcoatRoughnessMapUv),f.push(E.iridescenceMapUv),f.push(E.iridescenceThicknessMapUv),f.push(E.sheenColorMapUv),f.push(E.sheenRoughnessMapUv),f.push(E.specularMapUv),f.push(E.specularColorMapUv),f.push(E.specularIntensityMapUv),f.push(E.transmissionMapUv),f.push(E.thicknessMapUv),f.push(E.combine),f.push(E.fogExp2),f.push(E.sizeAttenuation),f.push(E.morphTargetsCount),f.push(E.morphAttributeCount),f.push(E.numSunLights),f.push(E.numDirLights),f.push(E.numPointLights),f.push(E.numSpotLights),f.push(E.numSpotLightMaps),f.push(E.numHemiLights),f.push(E.numRectAreaLights),f.push(E.numSunLightShadows),f.push(E.numDirLightShadows),f.push(E.numPointLightShadows),f.push(E.numSpotLightShadows),f.push(E.numSpotLightShadowsWithMaps),f.push(E.numLightProbes),f.push(E.shadowMapType),f.push(E.toneMapping),f.push(E.numClippingPlanes),f.push(E.numClipIntersection),f.push(E.depthPacking)}function U(f,E){l.disableAll(),E.instancing&&l.enable(0),E.instancingColor&&l.enable(1),E.instancingMorph&&l.enable(2),E.matcap&&l.enable(3),E.envMap&&l.enable(4),E.normalMapObjectSpace&&l.enable(5),E.normalMapTangentSpace&&l.enable(6),E.clearcoat&&l.enable(7),E.iridescence&&l.enable(8),E.alphaTest&&l.enable(9),E.vertexColors&&l.enable(10),E.vertexAlphas&&l.enable(11),E.vertexUv1s&&l.enable(12),E.vertexUv2s&&l.enable(13),E.vertexUv3s&&l.enable(14),E.vertexTangents&&l.enable(15),E.anisotropy&&l.enable(16),E.alphaHash&&l.enable(17),E.batching&&l.enable(18),E.dispersion&&l.enable(19),E.retroreflection&&l.enable(24),E.batchingColor&&l.enable(20),E.gradientMap&&l.enable(21),E.packedNormalMap&&l.enable(22),E.vertexNormals&&l.enable(23),f.push(l.mask),l.disableAll(),E.fog&&l.enable(0),E.useFog&&l.enable(1),E.flatShading&&l.enable(2),E.logarithmicDepthBuffer&&l.enable(3),E.reversedDepthBuffer&&l.enable(4),E.skinning&&l.enable(5),E.morphTargets&&l.enable(6),E.morphNormals&&l.enable(7),E.morphColors&&l.enable(8),E.premultipliedAlpha&&l.enable(9),E.shadowMapEnabled&&l.enable(10),E.doubleSided&&l.enable(11),E.flipSided&&l.enable(12),E.useDepthPacking&&l.enable(13),E.dithering&&l.enable(14),E.transmission&&l.enable(15),E.sheen&&l.enable(16),E.opaque&&l.enable(17),E.pointsUvs&&l.enable(18),E.decodeVideoTexture&&l.enable(19),E.decodeVideoTextureEmissive&&l.enable(20),E.alphaToCoverage&&l.enable(21),E.numLightProbeGrids>0&&l.enable(22),E.hasPositionAttribute&&l.enable(23),f.push(l.mask)}function Y(f){const E=x[f.type];let F;if(E){const H=Pt[E];F=bi.clone(H.uniforms)}else F=f.uniforms;return F}function g(f,E){let F=I.get(E);return F!==void 0?++F.usedTimes:(F=new cu(e,E,f,o),_.push(F),I.set(E,F)),F}function b(f){if(--f.usedTimes===0){const E=_.indexOf(f);_[E]=_[_.length-1],_.pop(),I.delete(f.cacheKey),f.destroy()}}function S(f){u.remove(f)}function O(){u.dispose()}return{getParameters:W,getProgramCacheKey:h,getUniforms:Y,acquireProgram:g,releaseProgram:b,releaseShaderCache:S,programs:_,dispose:O}}function mu(){let e=new WeakMap;function t(l){return e.has(l)}function n(l){let u=e.get(l);return u===void 0&&(u={},e.set(l,u)),u}function i(l){e.delete(l)}function o(l,u,T){e.get(l)[u]=T}function r(){e=new WeakMap}return{has:t,get:n,remove:i,update:o,dispose:r}}function _u(e,t){return e.groupOrder!==t.groupOrder?e.groupOrder-t.groupOrder:e.renderOrder!==t.renderOrder?e.renderOrder-t.renderOrder:e.material.id!==t.material.id?e.material.id-t.material.id:e.materialVariant!==t.materialVariant?e.materialVariant-t.materialVariant:e.z!==t.z?e.z-t.z:e.id-t.id}function Za(e,t){return e.groupOrder!==t.groupOrder?e.groupOrder-t.groupOrder:e.renderOrder!==t.renderOrder?e.renderOrder-t.renderOrder:e.z!==t.z?t.z-e.z:e.id-t.id}function ja(){const e=[];let t=0;const n=[],i=[],o=[];function r(){t=0,n.length=0,i.length=0,o.length=0}function l(m){let x=0;return m.isInstancedMesh&&(x+=2),m.isSkinnedMesh&&(x+=1),x}function u(m,x,N,W,h,c){let U=e[t];return U===void 0?(U={id:m.id,object:m,geometry:x,material:N,materialVariant:l(m),groupOrder:W,renderOrder:m.renderOrder,z:h,group:c},e[t]=U):(U.id=m.id,U.object=m,U.geometry=x,U.material=N,U.materialVariant=l(m),U.groupOrder=W,U.renderOrder=m.renderOrder,U.z=h,U.group=c),t++,U}function T(m,x,N,W,h,c,U){U.reversedDepth===!0&&(h=-h);const Y=u(m,x,N,W,h,c);N.transmission>0?i.push(Y):N.transparent===!0?o.push(Y):n.push(Y)}function _(m,x,N,W,h,c){const U=u(m,x,N,W,h,c);N.transmission>0?i.unshift(U):N.transparent===!0?o.unshift(U):n.unshift(U)}function I(m,x){n.length>1&&n.sort(m||_u),i.length>1&&i.sort(x||Za),o.length>1&&o.sort(x||Za)}function P(){for(let m=t,x=e.length;m<x;m++){const N=e[m];if(N.id===null)break;N.id=null,N.object=null,N.geometry=null,N.material=null,N.group=null}}return{opaque:n,transmissive:i,transparent:o,init:r,push:T,unshift:_,finish:P,sort:I}}function gu(){let e=new WeakMap;function t(i,o){const r=e.get(i);let l;return r===void 0?(l=new ja,e.set(i,[l])):o>=r.length?(l=new ja,r.push(l)):l=r[o],l}function n(){e=new WeakMap}return{get:t,dispose:n}}function vu(){const e={};return{get:function(t){if(e[t.id]!==void 0)return e[t.id];let n;switch(t.type){case"SunLight":case"DirectionalLight":n={direction:new ye,color:new nt};break;case"SpotLight":n={position:new ye,direction:new ye,color:new nt,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":n={position:new ye,color:new nt,distance:0,decay:0};break;case"HemisphereLight":n={direction:new ye,skyColor:new nt,groundColor:new nt};break;case"RectAreaLight":n={color:new nt,position:new ye,halfWidth:new ye,halfHeight:new ye};break}return e[t.id]=n,n}}}function Su(){const e={};return{get:function(t){if(e[t.id]!==void 0)return e[t.id];let n;switch(t.type){case"SunLight":case"DirectionalLight":n={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new tt};break;case"SpotLight":n={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new tt};break;case"PointLight":n={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new tt,shadowCameraNear:1,shadowCameraFar:1e3};break}return e[t.id]=n,n}}}let Eu=0;function Mu(e,t){return(t.castShadow?2:0)-(e.castShadow?2:0)+(t.map?1:0)-(e.map?1:0)}function xu(e){const t=new vu,n=Su(),i={version:0,hash:{sunLength:-1,directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numSunShadows:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],sun:[],sunShadow:[],sunShadowMap:[],sunShadowMatrix:[],sunShadowCascade:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let _=0;_<9;_++)i.probe.push(new ye);const o=new ye,r=new hn,l=new hn;function u(_){let I=0,P=0,m=0;for(let k=0;k<9;k++)i.probe[k].set(0,0,0);let x=0,N=0,W=0,h=0,c=0,U=0,Y=0,g=0,b=0,S=0,O=0,f=0,E=0,F=0;_.sort(Mu);for(let k=0,j=_.length;k<j;k++){const w=_[k],q=w.color,$=w.intensity,Z=w.distance;let ae=null;if(w.shadow&&w.shadow.map&&(w.shadow.map.texture.format===pn?ae=w.shadow.map.texture:ae=w.shadow.map.depthTexture||w.shadow.map.texture),w.isAmbientLight)I+=q.r*$,P+=q.g*$,m+=q.b*$;else if(w.isLightProbe){for(let Q=0;Q<9;Q++)i.probe[Q].addScaledVector(w.sh.coefficients[Q],$);F++}else if(w.isSunLight){const Q=t.get(w);if(Q.color.copy(w.color).multiplyScalar(w.intensity),w.castShadow){const te=w.shadow,ne=n.get(w);ne.shadowIntensity=te.intensity,ne.shadowBias=te.bias,ne.shadowNormalBias=te.normalBias,ne.shadowRadius=te.radius,ne.shadowMapSize.copy(te.mapSize).multiply(te.getFrameExtents()),i.sunShadow[N]=ne,i.sunShadowMap[N]=ae;const Ue=te.getViewportCount();for(let De=0;De<Ue;De++)i.sunShadowMatrix[W+De]=te.getMatrix(De),i.sunShadowCascade[W+De]=te._cascadeData[De];W+=Ue,N++}i.sun[x]=Q,x++}else if(w.isDirectionalLight){const Q=t.get(w);if(Q.color.copy(w.color).multiplyScalar(w.intensity),w.castShadow){const te=w.shadow,ne=n.get(w);ne.shadowIntensity=te.intensity,ne.shadowBias=te.bias,ne.shadowNormalBias=te.normalBias,ne.shadowRadius=te.radius,ne.shadowMapSize=te.mapSize,i.directionalShadow[h]=ne,i.directionalShadowMap[h]=ae,i.directionalShadowMatrix[h]=w.shadow.matrix,b++}i.directional[h]=Q,h++}else if(w.isSpotLight){const Q=t.get(w);Q.position.setFromMatrixPosition(w.matrixWorld),Q.color.copy(q).multiplyScalar($),Q.distance=Z,Q.coneCos=Math.cos(w.angle),Q.penumbraCos=Math.cos(w.angle*(1-w.penumbra)),Q.decay=w.decay,i.spot[U]=Q;const te=w.shadow;if(w.map&&(i.spotLightMap[f]=w.map,f++,te.updateMatrices(w),w.castShadow&&E++),i.spotLightMatrix[U]=te.matrix,w.castShadow){const ne=n.get(w);ne.shadowIntensity=te.intensity,ne.shadowBias=te.bias,ne.shadowNormalBias=te.normalBias,ne.shadowRadius=te.radius,ne.shadowMapSize=te.mapSize,i.spotShadow[U]=ne,i.spotShadowMap[U]=ae,O++}U++}else if(w.isRectAreaLight){const Q=t.get(w);Q.color.copy(q).multiplyScalar($),Q.halfWidth.set(w.width*.5,0,0),Q.halfHeight.set(0,w.height*.5,0),i.rectArea[Y]=Q,Y++}else if(w.isPointLight){const Q=t.get(w);if(Q.color.copy(w.color).multiplyScalar(w.intensity),Q.distance=w.distance,Q.decay=w.decay,w.castShadow){const te=w.shadow,ne=n.get(w);ne.shadowIntensity=te.intensity,ne.shadowBias=te.bias,ne.shadowNormalBias=te.normalBias,ne.shadowRadius=te.radius,ne.shadowMapSize=te.mapSize,ne.shadowCameraNear=te.camera.near,ne.shadowCameraFar=te.camera.far,i.pointShadow[c]=ne,i.pointShadowMap[c]=ae,i.pointShadowMatrix[c]=w.shadow.matrix,S++}i.point[c]=Q,c++}else if(w.isHemisphereLight){const Q=t.get(w);Q.skyColor.copy(w.color).multiplyScalar($),Q.groundColor.copy(w.groundColor).multiplyScalar($),i.hemi[g]=Q,g++}}Y>0&&(e.has("OES_texture_float_linear")===!0?(i.rectAreaLTC1=ue.LTC_FLOAT_1,i.rectAreaLTC2=ue.LTC_FLOAT_2):(i.rectAreaLTC1=ue.LTC_HALF_1,i.rectAreaLTC2=ue.LTC_HALF_2)),i.ambient[0]=I,i.ambient[1]=P,i.ambient[2]=m;const H=i.hash;(H.sunLength!==x||H.directionalLength!==h||H.pointLength!==c||H.spotLength!==U||H.rectAreaLength!==Y||H.hemiLength!==g||H.numSunShadows!==N||H.numDirectionalShadows!==b||H.numPointShadows!==S||H.numSpotShadows!==O||H.numSpotMaps!==f||H.numLightProbes!==F)&&(i.sun.length=x,i.directional.length=h,i.spot.length=U,i.rectArea.length=Y,i.point.length=c,i.hemi.length=g,i.sunShadow.length=N,i.sunShadowMap.length=N,i.sunShadowMatrix.length=W,i.sunShadowCascade.length=W,i.directionalShadow.length=b,i.directionalShadowMap.length=b,i.directionalShadowMatrix.length=b,i.pointShadow.length=S,i.pointShadowMap.length=S,i.pointShadowMatrix.length=S,i.spotShadow.length=O,i.spotShadowMap.length=O,i.spotLightMatrix.length=O+f-E,i.spotLightMap.length=f,i.numSpotLightShadowsWithMaps=E,i.numLightProbes=F,H.sunLength=x,H.directionalLength=h,H.pointLength=c,H.spotLength=U,H.rectAreaLength=Y,H.hemiLength=g,H.numSunShadows=N,H.numDirectionalShadows=b,H.numPointShadows=S,H.numSpotShadows=O,H.numSpotMaps=f,H.numLightProbes=F,i.version=Eu++)}function T(_,I){let P=0,m=0,x=0,N=0,W=0,h=0;const c=I.matrixWorldInverse;for(let U=0,Y=_.length;U<Y;U++){const g=_[U];if(g.isSunLight){const b=i.sun[P];b.direction.setFromMatrixPosition(g.matrixWorld),b.direction.transformDirection(c),P++}else if(g.isDirectionalLight){const b=i.directional[m];b.direction.setFromMatrixPosition(g.matrixWorld),o.setFromMatrixPosition(g.target.matrixWorld),b.direction.sub(o),b.direction.transformDirection(c),m++}else if(g.isSpotLight){const b=i.spot[N];b.position.setFromMatrixPosition(g.matrixWorld),b.position.applyMatrix4(c),b.direction.setFromMatrixPosition(g.matrixWorld),o.setFromMatrixPosition(g.target.matrixWorld),b.direction.sub(o),b.direction.transformDirection(c),N++}else if(g.isRectAreaLight){const b=i.rectArea[W];b.position.setFromMatrixPosition(g.matrixWorld),b.position.applyMatrix4(c),l.identity(),r.copy(g.matrixWorld),r.premultiply(c),l.extractRotation(r),b.halfWidth.set(g.width*.5,0,0),b.halfHeight.set(0,g.height*.5,0),b.halfWidth.applyMatrix4(l),b.halfHeight.applyMatrix4(l),W++}else if(g.isPointLight){const b=i.point[x];b.position.setFromMatrixPosition(g.matrixWorld),b.position.applyMatrix4(c),x++}else if(g.isHemisphereLight){const b=i.hemi[h];b.direction.setFromMatrixPosition(g.matrixWorld),b.direction.transformDirection(c),h++}}}return{setup:u,setupView:T,state:i}}function Qa(e){const t=new xu(e),n=[],i=[],o=[];function r(m){P.camera=m,n.length=0,i.length=0,o.length=0}function l(m){n.push(m)}function u(m){i.push(m)}function T(m){o.push(m)}function _(){t.setup(n)}function I(m){t.setupView(n,m)}const P={lightsArray:n,shadowsArray:i,lightProbeGridArray:o,camera:null,lights:t,transmissionRenderTarget:{},textureUnits:0};return{init:r,state:P,setupLights:_,setupLightsView:I,pushLight:l,pushShadow:u,pushLightProbeGrid:T}}function Tu(e){let t=new WeakMap;function n(o,r=0){const l=t.get(o);let u;return l===void 0?(u=new Qa(e),t.set(o,[u])):r>=l.length?(u=new Qa(e),l.push(u)):u=l[r],u}function i(){t=new WeakMap}return{get:n,dispose:i}}const bu=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,Au=`uniform sampler2D shadow_pass;
uniform vec2 resolution;
uniform float radius;
void main() {
	const float samples = float( VSM_SAMPLES );
	float mean = 0.0;
	float squared_mean = 0.0;
	float uvStride = samples <= 1.0 ? 0.0 : 2.0 / ( samples - 1.0 );
	float uvStart = samples <= 1.0 ? 0.0 : - 1.0;
	for ( float i = 0.0; i < samples; i ++ ) {
		float uvOffset = uvStart + i * uvStride;
		#ifdef HORIZONTAL_PASS
			vec2 distribution = texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( uvOffset, 0.0 ) * radius ) / resolution ).rg;
			mean += distribution.x;
			squared_mean += distribution.y * distribution.y + distribution.x * distribution.x;
		#else
			float depth = texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( 0.0, uvOffset ) * radius ) / resolution ).r;
			mean += depth;
			squared_mean += depth * depth;
		#endif
	}
	mean = mean / samples;
	squared_mean = squared_mean / samples;
	float std_dev = sqrt( max( 0.0, squared_mean - mean * mean ) );
	gl_FragColor = vec4( mean, std_dev, 0.0, 1.0 );
}`,Ru=[new ye(1,0,0),new ye(-1,0,0),new ye(0,1,0),new ye(0,-1,0),new ye(0,0,1),new ye(0,0,-1)],Cu=[new ye(0,-1,0),new ye(0,-1,0),new ye(0,0,1),new ye(0,0,-1),new ye(0,-1,0),new ye(0,-1,0)],Ja=new hn,En=new ye,ci=new ye;function Pu(e,t,n){let i=new or;const o=new tt,r=new tt,l=new wt,u=new Bo,T=new Ho,_={},I=n.maxTextureSize,P={[Cn]:Dt,[Dt]:Cn,[kt]:kt},m=new Vt({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new tt},radius:{value:4}},vertexShader:bu,fragmentShader:Au}),x=m.clone();x.defines.HORIZONTAL_PASS=1;const N=new Wn;N.setAttribute("position",new hi(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));const W=new yt(N,m),h=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=On;let c=this.type;this.render=function(S,O,f){if(h.enabled===!1||h.autoUpdate===!1&&h.needsUpdate===!1||S.length===0)return;this.type===Go&&(je("WebGLShadowMap: PCFSoftShadowMap has been removed. Using PCFShadowMap instead."),this.type=On);const E=e.getRenderTarget(),F=e.getActiveCubeFace(),H=e.getActiveMipmapLevel(),k=e.state;k.setBlending(Wt),k.buffers.depth.getReversed()===!0?k.buffers.color.setClear(0,0,0,0):k.buffers.color.setClear(1,1,1,1),k.buffers.depth.setTest(!0),k.setScissorTest(!1);const j=c!==this.type;j&&O.traverse(function(w){w.material&&(Array.isArray(w.material)?w.material.forEach(q=>q.needsUpdate=!0):w.material.needsUpdate=!0)});for(let w=0,q=S.length;w<q;w++){const $=S[w],Z=$.shadow;if(Z===void 0){je("WebGLShadowMap:",$,"has no shadow.");continue}if(Z.autoUpdate===!1&&Z.needsUpdate===!1)continue;o.copy(Z.mapSize);const ae=Z.getFrameExtents();o.multiply(ae),r.copy(Z.mapSize),(o.x>I||o.y>I)&&(o.x>I&&(r.x=Math.floor(I/ae.x),o.x=r.x*ae.x,Z.mapSize.x=r.x),o.y>I&&(r.y=Math.floor(I/ae.y),o.y=r.y*ae.y,Z.mapSize.y=r.y));const Q=e.state.buffers.depth.getReversed();if(Z.camera._reversedDepth=Q,Z.map===null||j===!0){if(Z.map!==null&&(Z.map.depthTexture!==null&&(Z.map.depthTexture.dispose(),Z.map.depthTexture=null),Z.map.dispose()),this.type===Tn){if($.isPointLight){je("WebGLShadowMap: VSM shadow maps are not supported for PointLights. Use PCF or BasicShadowMap instead.");continue}Z.map=new Nt(o.x,o.y,{format:pn,type:Xt,minFilter:Lt,magFilter:Lt,generateMipmaps:!1}),Z.map.texture.name=$.name+".shadowMap",Z.map.depthTexture=new Vn(o.x,o.y,jt),Z.map.depthTexture.name=$.name+".shadowMapDepth",Z.map.depthTexture.format=mn,Z.map.depthTexture.compareFunction=null,Z.map.depthTexture.minFilter=$t,Z.map.depthTexture.magFilter=$t}else $.isPointLight?(Z.map=new Nr(o.x),Z.map.depthTexture=new Vo(o.x,en)):(Z.map=new Nt(o.x,o.y),Z.map.depthTexture=new Vn(o.x,o.y,en)),Z.map.depthTexture.name=$.name+".shadowMap",Z.map.depthTexture.format=mn,this.type===On?(Z.map.depthTexture.compareFunction=Q?xi:Ti,Z.map.depthTexture.minFilter=Lt,Z.map.depthTexture.magFilter=Lt):(Z.map.depthTexture.compareFunction=null,Z.map.depthTexture.minFilter=$t,Z.map.depthTexture.magFilter=$t);Z.camera.updateProjectionMatrix()}Z.map.isWebGLCubeRenderTarget!==!0&&(Z.map.width!==o.x||Z.map.height!==o.y)&&Z.map.setSize(o.x,o.y);const te=Z.map.isWebGLCubeRenderTarget?6:Z.getViewportCount();$.isPointLight!==!0&&Z.updateMatrices($,f);for(let ne=0;ne<te;ne++){const Ue=Z.getCamera(ne);if($.isPointLight){const De=Z.camera,ft=Z.matrix,Ye=$.distance||De.far;Ye!==De.far&&(De.far=Ye,De.updateProjectionMatrix()),En.setFromMatrixPosition($.matrixWorld),De.position.copy(En),ci.copy(De.position),ci.add(Ru[ne]),De.up.copy(Cu[ne]),De.lookAt(ci),De.updateMatrixWorld(),ft.makeTranslation(-En.x,-En.y,-En.z),Ja.multiplyMatrices(De.projectionMatrix,De.matrixWorldInverse),Z._frustum.setFromProjectionMatrix(Ja,De.coordinateSystem,De.reversedDepth)}if(Z.map.isWebGLCubeRenderTarget)e.setRenderTarget(Z.map,ne),e.clear();else{ne===0&&(e.setRenderTarget(Z.map),e.clear());const De=Z.getViewport(ne);l.set(r.x*De.x,r.y*De.y,r.x*De.z,r.y*De.w),k.viewport(l)}i=Z.getFrustum(ne),g(O,f,Ue,$,this.type)}Z.isPointLightShadow!==!0&&this.type===Tn&&U(Z,f),Z.needsUpdate=!1}c=this.type,h.needsUpdate=!1,e.setRenderTarget(E,F,H)};function U(S,O){const f=t.update(W);m.defines.VSM_SAMPLES!==S.blurSamples&&(m.defines.VSM_SAMPLES=S.blurSamples,x.defines.VSM_SAMPLES=S.blurSamples,m.needsUpdate=!0,x.needsUpdate=!0),S.mapPass===null?S.mapPass=new Nt(o.x,o.y,{format:pn,type:Xt}):(S.mapPass.width!==S.map.width||S.mapPass.height!==S.map.height)&&S.mapPass.setSize(S.map.width,S.map.height),m.uniforms.shadow_pass.value=S.map.depthTexture,m.uniforms.resolution.value.set(S.map.width,S.map.height),m.uniforms.radius.value=S.radius,e.setRenderTarget(S.mapPass),e.clear(),e.renderBufferDirect(O,null,f,m,W,null),x.uniforms.shadow_pass.value=S.mapPass.texture,x.uniforms.resolution.value.set(S.map.width,S.map.height),x.uniforms.radius.value=S.radius,e.setRenderTarget(S.map),e.clear(),e.renderBufferDirect(O,null,f,x,W,null)}function Y(S,O,f,E){let F=null;const H=f.isPointLight===!0?S.customDistanceMaterial:S.customDepthMaterial;if(H!==void 0)F=H;else if(F=f.isPointLight===!0?T:u,e.localClippingEnabled&&O.clipShadows===!0&&Array.isArray(O.clippingPlanes)&&O.clippingPlanes.length!==0||O.displacementMap&&O.displacementScale!==0||O.alphaMap&&O.alphaTest>0||O.map&&O.alphaTest>0||O.alphaToCoverage===!0){const k=F.uuid,j=O.uuid;let w=_[k];w===void 0&&(w={},_[k]=w);let q=w[j];q===void 0&&(q=F.clone(),w[j]=q,O.addEventListener("dispose",b)),F=q}if(F.visible=O.visible,F.wireframe=O.wireframe,E===Tn?F.side=O.shadowSide!==null?O.shadowSide:O.side:F.side=O.shadowSide!==null?O.shadowSide:P[O.side],F.alphaMap=O.alphaMap,F.alphaTest=O.alphaToCoverage===!0?.5:O.alphaTest,F.map=O.map,F.clipShadows=O.clipShadows,F.clippingPlanes=O.clippingPlanes,F.clipIntersection=O.clipIntersection,F.displacementMap=O.displacementMap,F.displacementScale=O.displacementScale,F.displacementBias=O.displacementBias,F.wireframeLinewidth=O.wireframeLinewidth,F.linewidth=O.linewidth,f.isPointLight===!0&&F.isMeshDistanceMaterial===!0){const k=e.properties.get(F);k.light=f}return F}function g(S,O,f,E,F){if(S.visible===!1)return;if(S.layers.test(O.layers)&&(S.isMesh||S.isLine||S.isPoints)&&(S.castShadow||S.receiveShadow&&F===Tn)&&(!S.frustumCulled||S.intersectsFrustum(i))){S.modelViewMatrix.multiplyMatrices(f.matrixWorldInverse,S.matrixWorld);const j=t.update(S),w=S.material;if(Array.isArray(w)){const q=j.groups;for(let $=0,Z=q.length;$<Z;$++){const ae=q[$],Q=w[ae.materialIndex];if(Q&&Q.visible){const te=Y(S,Q,E,F);S.onBeforeShadow(e,S,O,f,j,te,ae),e.renderBufferDirect(f,null,j,te,S,ae),S.onAfterShadow(e,S,O,f,j,te,ae)}}}else if(w.visible){const q=Y(S,w,E,F);S.onBeforeShadow(e,S,O,f,j,q,null),e.renderBufferDirect(f,null,j,q,S,null),S.onAfterShadow(e,S,O,f,j,q,null)}}const k=S.children;for(let j=0,w=k.length;j<w;j++)g(k[j],O,f,E,F)}function b(S){S.target.removeEventListener("dispose",b);for(const f in _){const E=_[f],F=S.target.uuid;F in E&&(E[F].dispose(),delete E[F])}}}function wu(e,t){function n(){let A=!1;const fe=new wt;let X=null;const de=new wt(0,0,0,0);return{setMask:function(Se){X!==Se&&!A&&(e.colorMask(Se,Se,Se,Se),X=Se)},setLocked:function(Se){A=Se},setClear:function(Se,ee,d,v,at){at===!0&&(Se*=v,ee*=v,d*=v),fe.set(Se,ee,d,v),de.equals(fe)===!1&&(e.clearColor(Se,ee,d,v),de.copy(fe))},reset:function(){A=!1,X=null,de.set(-1,0,0,0)}}}function i(){let A=!1,fe=!1,X=null,de=null,Se=null;return{setReversed:function(ee){if(fe!==ee){const d=t.get("EXT_clip_control");ee?d.clipControlEXT(d.LOWER_LEFT_EXT,d.ZERO_TO_ONE_EXT):d.clipControlEXT(d.LOWER_LEFT_EXT,d.NEGATIVE_ONE_TO_ONE_EXT),fe=ee;const v=Se;Se=null,this.setClear(v)}},getReversed:function(){return fe},setTest:function(ee){ee?J(e.DEPTH_TEST):Re(e.DEPTH_TEST)},setMask:function(ee){X!==ee&&!A&&(e.depthMask(ee),X=ee)},setFunc:function(ee){if(fe&&(ee=Ts[ee]),de!==ee){switch(ee){case es:e.depthFunc(e.NEVER);break;case $o:e.depthFunc(e.ALWAYS);break;case Jo:e.depthFunc(e.LESS);break;case ki:e.depthFunc(e.LEQUAL);break;case Qo:e.depthFunc(e.EQUAL);break;case jo:e.depthFunc(e.GEQUAL);break;case Zo:e.depthFunc(e.GREATER);break;case qo:e.depthFunc(e.NOTEQUAL);break;default:e.depthFunc(e.LEQUAL)}de=ee}},setLocked:function(ee){A=ee},setClear:function(ee){Se!==ee&&(Se=ee,fe&&(ee=1-ee),e.clearDepth(ee))},reset:function(){A=!1,X=null,de=null,Se=null,fe=!1}}}function o(){let A=!1,fe=null,X=null,de=null,Se=null,ee=null,d=null,v=null,at=null;return{setTest:function(qe){A||(qe?J(e.STENCIL_TEST):Re(e.STENCIL_TEST))},setMask:function(qe){fe!==qe&&!A&&(e.stencilMask(qe),fe=qe)},setFunc:function(qe,It,Ot){(X!==qe||de!==It||Se!==Ot)&&(e.stencilFunc(qe,It,Ot),X=qe,de=It,Se=Ot)},setOp:function(qe,It,Ot){(ee!==qe||d!==It||v!==Ot)&&(e.stencilOp(qe,It,Ot),ee=qe,d=It,v=Ot)},setLocked:function(qe){A=qe},setClear:function(qe){at!==qe&&(e.clearStencil(qe),at=qe)},reset:function(){A=!1,fe=null,X=null,de=null,Se=null,ee=null,d=null,v=null,at=null}}}const r=new n,l=new i,u=new o,T=new WeakMap,_=new WeakMap;let I={},P={},m={},x=new WeakMap,N=[],W=null,h=!1,c=null,U=null,Y=null,g=null,b=null,S=null,O=null,f=new nt(0,0,0),E=0,F=!1,H=null,k=null,j=null,w=null,q=null;const $=e.getParameter(e.MAX_COMBINED_TEXTURE_IMAGE_UNITS);let Z=!1,ae=0;const Q=e.getParameter(e.VERSION);Q.indexOf("WebGL")!==-1?(ae=parseFloat(/^WebGL (\d)/.exec(Q)[1]),Z=ae>=1):Q.indexOf("OpenGL ES")!==-1&&(ae=parseFloat(/^OpenGL ES (\d)/.exec(Q)[1]),Z=ae>=2);let te=null,ne={};const Ue=e.getParameter(e.SCISSOR_BOX),De=e.getParameter(e.VIEWPORT),ft=new wt().fromArray(Ue),Ye=new wt().fromArray(De);function Ke(A,fe,X,de){const Se=new Uint8Array(4),ee=e.createTexture();e.bindTexture(A,ee),e.texParameteri(A,e.TEXTURE_MIN_FILTER,e.NEAREST),e.texParameteri(A,e.TEXTURE_MAG_FILTER,e.NEAREST);for(let d=0;d<X;d++)A===e.TEXTURE_3D||A===e.TEXTURE_2D_ARRAY?e.texImage3D(fe,0,e.RGBA,1,1,de,0,e.RGBA,e.UNSIGNED_BYTE,Se):e.texImage2D(fe+d,0,e.RGBA,1,1,0,e.RGBA,e.UNSIGNED_BYTE,Se);return ee}const z={};z[e.TEXTURE_2D]=Ke(e.TEXTURE_2D,e.TEXTURE_2D,1),z[e.TEXTURE_CUBE_MAP]=Ke(e.TEXTURE_CUBE_MAP,e.TEXTURE_CUBE_MAP_POSITIVE_X,6),z[e.TEXTURE_2D_ARRAY]=Ke(e.TEXTURE_2D_ARRAY,e.TEXTURE_2D_ARRAY,1,1),z[e.TEXTURE_3D]=Ke(e.TEXTURE_3D,e.TEXTURE_3D,1,1),r.setClear(0,0,0,1),l.setClear(1),u.setClear(0),J(e.DEPTH_TEST),l.setFunc(ki),He(!1),it(Wi),J(e.CULL_FACE),ke(Wt);function J(A){I[A]!==!0&&(e.enable(A),I[A]=!0)}function Re(A){I[A]!==!1&&(e.disable(A),I[A]=!1)}function Ne(A,fe){return m[A]!==fe?(e.bindFramebuffer(A,fe),m[A]=fe,A===e.DRAW_FRAMEBUFFER&&(m[e.FRAMEBUFFER]=fe),A===e.FRAMEBUFFER&&(m[e.DRAW_FRAMEBUFFER]=fe),!0):!1}function Te(A,fe){let X=N,de=!1;if(A){X=x.get(fe),X===void 0&&(X=[],x.set(fe,X));const Se=A.textures;if(X.length!==Se.length||X[0]!==e.COLOR_ATTACHMENT0){for(let ee=0,d=Se.length;ee<d;ee++)X[ee]=e.COLOR_ATTACHMENT0+ee;X.length=Se.length,de=!0}}else X[0]!==e.BACK&&(X[0]=e.BACK,de=!0);de&&e.drawBuffers(X)}function Ve(A){return W!==A?(e.useProgram(A),W=A,!0):!1}const ht={[vn]:e.FUNC_ADD,[ho]:e.FUNC_SUBTRACT,[uo]:e.FUNC_REVERSE_SUBTRACT};ht[bs]=e.MIN,ht[As]=e.MAX;const Be={[Po]:e.ZERO,[Co]:e.ONE,[Ro]:e.SRC_COLOR,[Ao]:e.SRC_ALPHA,[bo]:e.SRC_ALPHA_SATURATE,[To]:e.DST_COLOR,[xo]:e.DST_ALPHA,[Mo]:e.ONE_MINUS_SRC_COLOR,[Eo]:e.ONE_MINUS_SRC_ALPHA,[So]:e.ONE_MINUS_DST_COLOR,[vo]:e.ONE_MINUS_DST_ALPHA,[go]:e.CONSTANT_COLOR,[_o]:e.ONE_MINUS_CONSTANT_COLOR,[mo]:e.CONSTANT_ALPHA,[po]:e.ONE_MINUS_CONSTANT_ALPHA};function ke(A,fe,X,de,Se,ee,d,v,at,qe){if(A===Wt){h===!0&&(Re(e.BLEND),h=!1);return}if(h===!1&&(J(e.BLEND),h=!0),A!==is){if(A!==c||qe!==F){if((U!==vn||b!==vn)&&(e.blendEquation(e.FUNC_ADD),U=vn,b=vn),qe)switch(A){case Bn:e.blendFuncSeparate(e.ONE,e.ONE_MINUS_SRC_ALPHA,e.ONE,e.ONE_MINUS_SRC_ALPHA);break;case Ki:e.blendFunc(e.ONE,e.ONE);break;case Yi:e.blendFuncSeparate(e.ZERO,e.ONE_MINUS_SRC_COLOR,e.ZERO,e.ONE);break;case Xi:e.blendFuncSeparate(e.DST_COLOR,e.ONE_MINUS_SRC_ALPHA,e.ZERO,e.ONE);break;default:ct("WebGLState: Invalid blending: ",A);break}else switch(A){case Bn:e.blendFuncSeparate(e.SRC_ALPHA,e.ONE_MINUS_SRC_ALPHA,e.ONE,e.ONE_MINUS_SRC_ALPHA);break;case Ki:e.blendFuncSeparate(e.SRC_ALPHA,e.ONE,e.ONE,e.ONE);break;case Yi:ct("WebGLState: SubtractiveBlending requires material.premultipliedAlpha = true");break;case Xi:ct("WebGLState: MultiplyBlending requires material.premultipliedAlpha = true");break;default:ct("WebGLState: Invalid blending: ",A);break}Y=null,g=null,S=null,O=null,f.set(0,0,0),E=0,c=A,F=qe}return}Se=Se||fe,ee=ee||X,d=d||de,(fe!==U||Se!==b)&&(e.blendEquationSeparate(ht[fe],ht[Se]),U=fe,b=Se),(X!==Y||de!==g||ee!==S||d!==O)&&(e.blendFuncSeparate(Be[X],Be[de],Be[ee],Be[d]),Y=X,g=de,S=ee,O=d),(v.equals(f)===!1||at!==E)&&(e.blendColor(v.r,v.g,v.b,at),f.copy(v),E=at),c=A,F=!1}function Je(A,fe){A.side===kt?Re(e.CULL_FACE):J(e.CULL_FACE);let X=A.side===Dt;fe&&(X=!X),He(X),A.blending===Bn&&A.transparent===!1?ke(Wt):ke(A.blending,A.blendEquation,A.blendSrc,A.blendDst,A.blendEquationAlpha,A.blendSrcAlpha,A.blendDstAlpha,A.blendColor,A.blendAlpha,A.premultipliedAlpha),l.setFunc(A.depthFunc),l.setTest(A.depthTest),l.setMask(A.depthWrite),r.setMask(A.colorWrite);const de=A.stencilWrite;u.setTest(de),de&&(u.setMask(A.stencilWriteMask),u.setFunc(A.stencilFunc,A.stencilRef,A.stencilFuncMask),u.setOp(A.stencilFail,A.stencilZFail,A.stencilZPass)),Tt(A.polygonOffset,A.polygonOffsetFactor,A.polygonOffsetUnits),A.alphaToCoverage===!0?J(e.SAMPLE_ALPHA_TO_COVERAGE):Re(e.SAMPLE_ALPHA_TO_COVERAGE)}function He(A){H!==A&&(A?e.frontFace(e.CW):e.frontFace(e.CCW),H=A)}function it(A){A!==ts?(J(e.CULL_FACE),A!==k&&(A===Wi?e.cullFace(e.BACK):A===ns?e.cullFace(e.FRONT):e.cullFace(e.FRONT_AND_BACK))):Re(e.CULL_FACE),k=A}function mt(A){A!==j&&(Z&&e.lineWidth(A),j=A)}function Tt(A,fe,X){A?(J(e.POLYGON_OFFSET_FILL),(w!==fe||q!==X)&&(w=fe,q=X,l.getReversed()&&(fe=-fe),e.polygonOffset(fe,X))):Re(e.POLYGON_OFFSET_FILL)}function st(A){A?J(e.SCISSOR_TEST):Re(e.SCISSOR_TEST)}function ut(A){A===void 0&&(A=e.TEXTURE0+$-1),te!==A&&(e.activeTexture(A),te=A)}function R(A,fe,X){X===void 0&&(te===null?X=e.TEXTURE0+$-1:X=te);let de=ne[X];de===void 0&&(de={type:void 0,texture:void 0},ne[X]=de),(de.type!==A||de.texture!==fe)&&(te!==X&&(e.activeTexture(X),te=X),e.bindTexture(A,fe||z[A]),de.type=A,de.texture=fe)}function Et(){const A=ne[te];A!==void 0&&A.type!==void 0&&(e.bindTexture(A.type,null),A.type=void 0,A.texture=void 0)}function Xe(){try{e.compressedTexImage2D(...arguments)}catch(A){ct("WebGLState:",A)}}function p(){try{e.compressedTexImage3D(...arguments)}catch(A){ct("WebGLState:",A)}}function a(){try{e.texSubImage2D(...arguments)}catch(A){ct("WebGLState:",A)}}function C(){try{e.texSubImage3D(...arguments)}catch(A){ct("WebGLState:",A)}}function y(){try{e.compressedTexSubImage2D(...arguments)}catch(A){ct("WebGLState:",A)}}function G(){try{e.compressedTexSubImage3D(...arguments)}catch(A){ct("WebGLState:",A)}}function ie(){try{e.texStorage2D(...arguments)}catch(A){ct("WebGLState:",A)}}function se(){try{e.texStorage3D(...arguments)}catch(A){ct("WebGLState:",A)}}function V(){try{e.texImage2D(...arguments)}catch(A){ct("WebGLState:",A)}}function K(){try{e.texImage3D(...arguments)}catch(A){ct("WebGLState:",A)}}function le(A){return P[A]!==void 0?P[A]:e.getParameter(A)}function Ce(A,fe){P[A]!==fe&&(e.pixelStorei(A,fe),P[A]=fe)}function ge(A){ft.equals(A)===!1&&(e.scissor(A.x,A.y,A.z,A.w),ft.copy(A))}function ce(A){Ye.equals(A)===!1&&(e.viewport(A.x,A.y,A.z,A.w),Ye.copy(A))}function Pe(A,fe){let X=_.get(fe);X===void 0&&(X=new WeakMap,_.set(fe,X));let de=X.get(A);de===void 0&&(de=e.getUniformBlockIndex(fe,A.name),X.set(A,de))}function Le(A,fe){const de=_.get(fe).get(A);T.get(fe)!==de&&(e.uniformBlockBinding(fe,de,A.__bindingPointIndex),T.set(fe,de))}function Ie(){e.disable(e.BLEND),e.disable(e.CULL_FACE),e.disable(e.DEPTH_TEST),e.disable(e.POLYGON_OFFSET_FILL),e.disable(e.SCISSOR_TEST),e.disable(e.STENCIL_TEST),e.disable(e.SAMPLE_ALPHA_TO_COVERAGE),e.blendEquation(e.FUNC_ADD),e.blendFunc(e.ONE,e.ZERO),e.blendFuncSeparate(e.ONE,e.ZERO,e.ONE,e.ZERO),e.blendColor(0,0,0,0),e.colorMask(!0,!0,!0,!0),e.clearColor(0,0,0,0),e.depthMask(!0),e.depthFunc(e.LESS),l.setReversed(!1),e.clearDepth(1),e.stencilMask(4294967295),e.stencilFunc(e.ALWAYS,0,4294967295),e.stencilOp(e.KEEP,e.KEEP,e.KEEP),e.clearStencil(0),e.cullFace(e.BACK),e.frontFace(e.CCW),e.polygonOffset(0,0),e.activeTexture(e.TEXTURE0),e.bindFramebuffer(e.FRAMEBUFFER,null),e.bindFramebuffer(e.DRAW_FRAMEBUFFER,null),e.bindFramebuffer(e.READ_FRAMEBUFFER,null),e.useProgram(null),e.lineWidth(1),e.scissor(0,0,e.canvas.width,e.canvas.height),e.viewport(0,0,e.canvas.width,e.canvas.height),e.pixelStorei(e.PACK_ALIGNMENT,4),e.pixelStorei(e.UNPACK_ALIGNMENT,4),e.pixelStorei(e.UNPACK_FLIP_Y_WEBGL,!1),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),e.pixelStorei(e.UNPACK_COLORSPACE_CONVERSION_WEBGL,e.BROWSER_DEFAULT_WEBGL),e.pixelStorei(e.PACK_ROW_LENGTH,0),e.pixelStorei(e.PACK_SKIP_PIXELS,0),e.pixelStorei(e.PACK_SKIP_ROWS,0),e.pixelStorei(e.UNPACK_ROW_LENGTH,0),e.pixelStorei(e.UNPACK_IMAGE_HEIGHT,0),e.pixelStorei(e.UNPACK_SKIP_PIXELS,0),e.pixelStorei(e.UNPACK_SKIP_ROWS,0),e.pixelStorei(e.UNPACK_SKIP_IMAGES,0),I={},P={},te=null,ne={},m={},x=new WeakMap,N=[],W=null,h=!1,c=null,U=null,Y=null,g=null,b=null,S=null,O=null,f=new nt(0,0,0),E=0,F=!1,H=null,k=null,j=null,w=null,q=null,ft.set(0,0,e.canvas.width,e.canvas.height),Ye.set(0,0,e.canvas.width,e.canvas.height),r.reset(),l.reset(),u.reset()}return{buffers:{color:r,depth:l,stencil:u},enable:J,disable:Re,bindFramebuffer:Ne,drawBuffers:Te,useProgram:Ve,setBlending:ke,setMaterial:Je,setFlipSided:He,setCullFace:it,setLineWidth:mt,setPolygonOffset:Tt,setScissorTest:st,activeTexture:ut,bindTexture:R,unbindTexture:Et,compressedTexImage2D:Xe,compressedTexImage3D:p,texImage2D:V,texImage3D:K,pixelStorei:Ce,getParameter:le,updateUBOMapping:Pe,uniformBlockBinding:Le,texStorage2D:ie,texStorage3D:se,texSubImage2D:a,texSubImage3D:C,compressedTexSubImage2D:y,compressedTexSubImage3D:G,scissor:ge,viewport:ce,reset:Ie}}function Lu(e,t,n,i,o,r,l){const u=t.has("WEBGL_multisampled_render_to_texture")?t.get("WEBGL_multisampled_render_to_texture"):null,T=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),_=new tt,I=new WeakMap,P=new Set;let m;const x=new WeakMap;let N=!1;try{N=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch{}function W(p,a){return N?new OffscreenCanvas(p,a):gs("canvas")}function h(p,a,C){let y=1;const G=Xe(p);if((G.width>C||G.height>C)&&(y=C/Math.max(G.width,G.height)),y<1)if(typeof HTMLImageElement<"u"&&p instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&p instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&p instanceof ImageBitmap||typeof VideoFrame<"u"&&p instanceof VideoFrame){const ie=Math.floor(y*G.width),se=Math.floor(y*G.height);m===void 0&&(m=W(ie,se));const V=a?W(ie,se):m;return V.width=ie,V.height=se,V.getContext("2d").drawImage(p,0,0,ie,se),je("WebGLRenderer: Texture has been resized from ("+G.width+"x"+G.height+") to ("+ie+"x"+se+")."),V}else return"data"in p&&je("WebGLRenderer: Image in DataTexture is too big ("+G.width+"x"+G.height+")."),p;return p}function c(p){return p.generateMipmaps}function U(p){e.generateMipmap(p)}function Y(p){return p.isWebGLCubeRenderTarget?e.TEXTURE_CUBE_MAP:p.isWebGL3DRenderTarget?e.TEXTURE_3D:p.isWebGLArrayRenderTarget||p.isCompressedArrayTexture?e.TEXTURE_2D_ARRAY:e.TEXTURE_2D}function g(p,a,C,y,G,ie=!1){if(p!==null){if(e[p]!==void 0)return e[p];je("WebGLRenderer: Attempt to use non-existing WebGL internal format '"+p+"'")}let se;y&&(se=t.get("EXT_texture_norm16"),se||je("WebGLRenderer: Unable to use normalized textures without EXT_texture_norm16 extension"));let V=a;if(a===e.RED&&(C===e.FLOAT&&(V=e.R32F),C===e.HALF_FLOAT&&(V=e.R16F),C===e.UNSIGNED_BYTE&&(V=e.R8),C===e.UNSIGNED_SHORT&&se&&(V=se.R16_EXT),C===e.SHORT&&se&&(V=se.R16_SNORM_EXT)),a===e.RED_INTEGER&&(C===e.UNSIGNED_BYTE&&(V=e.R8UI),C===e.UNSIGNED_SHORT&&(V=e.R16UI),C===e.UNSIGNED_INT&&(V=e.R32UI),C===e.BYTE&&(V=e.R8I),C===e.SHORT&&(V=e.R16I),C===e.INT&&(V=e.R32I)),a===e.RG&&(C===e.FLOAT&&(V=e.RG32F),C===e.HALF_FLOAT&&(V=e.RG16F),C===e.UNSIGNED_BYTE&&(V=e.RG8),C===e.UNSIGNED_SHORT&&se&&(V=se.RG16_EXT),C===e.SHORT&&se&&(V=se.RG16_SNORM_EXT)),a===e.RG_INTEGER&&(C===e.UNSIGNED_BYTE&&(V=e.RG8UI),C===e.UNSIGNED_SHORT&&(V=e.RG16UI),C===e.UNSIGNED_INT&&(V=e.RG32UI),C===e.BYTE&&(V=e.RG8I),C===e.SHORT&&(V=e.RG16I),C===e.INT&&(V=e.RG32I)),a===e.RGB_INTEGER&&(C===e.UNSIGNED_BYTE&&(V=e.RGB8UI),C===e.UNSIGNED_SHORT&&(V=e.RGB16UI),C===e.UNSIGNED_INT&&(V=e.RGB32UI),C===e.BYTE&&(V=e.RGB8I),C===e.SHORT&&(V=e.RGB16I),C===e.INT&&(V=e.RGB32I)),a===e.RGBA_INTEGER&&(C===e.UNSIGNED_BYTE&&(V=e.RGBA8UI),C===e.UNSIGNED_SHORT&&(V=e.RGBA16UI),C===e.UNSIGNED_INT&&(V=e.RGBA32UI),C===e.BYTE&&(V=e.RGBA8I),C===e.SHORT&&(V=e.RGBA16I),C===e.INT&&(V=e.RGBA32I)),a===e.RGB&&(C===e.UNSIGNED_SHORT&&se&&(V=se.RGB16_EXT),C===e.SHORT&&se&&(V=se.RGB16_SNORM_EXT),C===e.UNSIGNED_INT_5_9_9_9_REV&&(V=e.RGB9_E5),C===e.UNSIGNED_INT_10F_11F_11F_REV&&(V=e.R11F_G11F_B10F)),a===e.RGBA){const K=ie?Er:dt.getTransfer(G);C===e.FLOAT&&(V=e.RGBA32F),C===e.HALF_FLOAT&&(V=e.RGBA16F),C===e.UNSIGNED_BYTE&&(V=K===ot?e.SRGB8_ALPHA8:e.RGBA8),C===e.UNSIGNED_SHORT&&se&&(V=se.RGBA16_EXT),C===e.SHORT&&se&&(V=se.RGBA16_SNORM_EXT),C===e.UNSIGNED_SHORT_4_4_4_4&&(V=e.RGBA4),C===e.UNSIGNED_SHORT_5_5_5_1&&(V=e.RGB5_A1)}return(V===e.R16F||V===e.R32F||V===e.RG16F||V===e.RG32F||V===e.RGBA16F||V===e.RGBA32F)&&t.get("EXT_color_buffer_float"),V}function b(p,a){let C;return p?a===null||a===en||a===Pn?C=e.DEPTH24_STENCIL8:a===jt?C=e.DEPTH32F_STENCIL8:a===kn&&(C=e.DEPTH24_STENCIL8,je("DepthTexture: 16 bit depth attachment is not supported with stencil. Using 24-bit attachment.")):a===null||a===en||a===Pn?C=e.DEPTH_COMPONENT24:a===jt?C=e.DEPTH_COMPONENT32F:a===kn&&(C=e.DEPTH_COMPONENT16),C}function S(p,a){return c(p)===!0||p.isFramebufferTexture&&p.minFilter!==$t&&p.minFilter!==Lt?Math.log2(Math.max(a.width,a.height))+1:p.mipmaps!==void 0&&p.mipmaps.length>0?p.mipmaps.length:p.isCompressedTexture&&Array.isArray(p.image)?a.mipmaps.length:1}function O(p){const a=p.target;a.removeEventListener("dispose",O),E(a),a.isVideoTexture&&I.delete(a),a.isHTMLTexture&&P.delete(a)}function f(p){const a=p.target;a.removeEventListener("dispose",f),H(a)}function E(p){const a=i.get(p);if(a.__webglInit===void 0)return;const C=p.source,y=x.get(C);if(y){const G=y[a.__cacheKey];G.usedTimes--,G.usedTimes===0&&F(p),Object.keys(y).length===0&&x.delete(C)}i.remove(p)}function F(p){const a=i.get(p);e.deleteTexture(a.__webglTexture);const C=p.source,y=x.get(C);delete y[a.__cacheKey],l.memory.textures--}function H(p){const a=i.get(p);if(p.depthTexture&&(p.depthTexture.dispose(),i.remove(p.depthTexture)),p.isWebGLCubeRenderTarget)for(let y=0;y<6;y++){if(Array.isArray(a.__webglFramebuffer[y]))for(let G=0;G<a.__webglFramebuffer[y].length;G++)e.deleteFramebuffer(a.__webglFramebuffer[y][G]);else e.deleteFramebuffer(a.__webglFramebuffer[y]);a.__webglDepthbuffer&&e.deleteRenderbuffer(a.__webglDepthbuffer[y])}else{if(Array.isArray(a.__webglFramebuffer))for(let y=0;y<a.__webglFramebuffer.length;y++)e.deleteFramebuffer(a.__webglFramebuffer[y]);else e.deleteFramebuffer(a.__webglFramebuffer);if(a.__webglDepthbuffer&&e.deleteRenderbuffer(a.__webglDepthbuffer),a.__webglMultisampledFramebuffer&&e.deleteFramebuffer(a.__webglMultisampledFramebuffer),a.__webglColorRenderbuffer)for(let y=0;y<a.__webglColorRenderbuffer.length;y++)a.__webglColorRenderbuffer[y]&&e.deleteRenderbuffer(a.__webglColorRenderbuffer[y]);a.__webglDepthRenderbuffer&&e.deleteRenderbuffer(a.__webglDepthRenderbuffer)}const C=p.textures;for(let y=0,G=C.length;y<G;y++){const ie=i.get(C[y]);ie.__webglTexture&&(e.deleteTexture(ie.__webglTexture),l.memory.textures--),i.remove(C[y])}i.remove(p)}let k=0;function j(){k=0}function w(){return k}function q(p){k=p}function $(){const p=k;return p>=o.maxTextures&&je("WebGLTextures: Trying to use "+(p+1)+" texture units while this GPU supports only "+o.maxTextures),k+=1,p}function Z(p){const a=[];return a.push(p.wrapS),a.push(p.wrapT),a.push(p.wrapR||0),a.push(p.magFilter),a.push(p.minFilter),a.push(p.anisotropy),a.push(p.internalFormat),a.push(p.format),a.push(p.type),a.push(p.generateMipmaps),a.push(p.premultiplyAlpha),a.push(p.flipY),a.push(p.unpackAlignment),a.push(p.colorSpace),a.join()}function ae(p,a){const C=i.get(p);if(p.isVideoTexture&&R(p),p.isRenderTargetTexture===!1&&p.isExternalTexture!==!0&&p.version>0&&C.__version!==p.version){const y=p.image;if(y===null)je("WebGLRenderer: Texture marked for update but no image data found.");else if(y.complete===!1)je("WebGLRenderer: Texture marked for update but image is incomplete");else{Re(C,p,a);return}}else p.isExternalTexture&&(C.__webglTexture=p.sourceTexture?p.sourceTexture:null);n.bindTexture(e.TEXTURE_2D,C.__webglTexture,e.TEXTURE0+a)}function Q(p,a){const C=i.get(p);if(p.isRenderTargetTexture===!1&&p.version>0&&C.__version!==p.version){Re(C,p,a);return}else p.isExternalTexture&&(C.__webglTexture=p.sourceTexture?p.sourceTexture:null);n.bindTexture(e.TEXTURE_2D_ARRAY,C.__webglTexture,e.TEXTURE0+a)}function te(p,a){const C=i.get(p);if(p.isRenderTargetTexture===!1&&p.version>0&&C.__version!==p.version){Re(C,p,a);return}n.bindTexture(e.TEXTURE_3D,C.__webglTexture,e.TEXTURE0+a)}function ne(p,a){const C=i.get(p);if(p.isCubeDepthTexture!==!0&&p.version>0&&C.__version!==p.version){Ne(C,p,a);return}n.bindTexture(e.TEXTURE_CUBE_MAP,C.__webglTexture,e.TEXTURE0+a)}const Ue={[Lo]:e.REPEAT,[ui]:e.CLAMP_TO_EDGE,[wo]:e.MIRRORED_REPEAT},De={[$t]:e.NEAREST,[Do]:e.NEAREST_MIPMAP_NEAREST,[Un]:e.NEAREST_MIPMAP_LINEAR,[Lt]:e.LINEAR,[jn]:e.LINEAR_MIPMAP_NEAREST,[ln]:e.LINEAR_MIPMAP_LINEAR},ft={[Fo]:e.NEVER,[Oo]:e.ALWAYS,[No]:e.LESS,[Ti]:e.LEQUAL,[Io]:e.EQUAL,[xi]:e.GEQUAL,[yo]:e.GREATER,[Uo]:e.NOTEQUAL};function Ye(p,a){if(a.type===jt&&t.has("OES_texture_float_linear")===!1&&(a.magFilter===Lt||a.magFilter===jn||a.magFilter===Un||a.magFilter===ln||a.minFilter===Lt||a.minFilter===jn||a.minFilter===Un||a.minFilter===ln)&&je("WebGLRenderer: Unable to use linear filtering with floating point textures. OES_texture_float_linear not supported on this device."),e.texParameteri(p,e.TEXTURE_WRAP_S,Ue[a.wrapS]),e.texParameteri(p,e.TEXTURE_WRAP_T,Ue[a.wrapT]),(p===e.TEXTURE_3D||p===e.TEXTURE_2D_ARRAY)&&e.texParameteri(p,e.TEXTURE_WRAP_R,Ue[a.wrapR]),e.texParameteri(p,e.TEXTURE_MAG_FILTER,De[a.magFilter]),e.texParameteri(p,e.TEXTURE_MIN_FILTER,De[a.minFilter]),a.compareFunction&&(e.texParameteri(p,e.TEXTURE_COMPARE_MODE,e.COMPARE_REF_TO_TEXTURE),e.texParameteri(p,e.TEXTURE_COMPARE_FUNC,ft[a.compareFunction])),t.has("EXT_texture_filter_anisotropic")===!0){if(a.magFilter===$t||a.minFilter!==Un&&a.minFilter!==ln||a.type===jt&&t.has("OES_texture_float_linear")===!1)return;if(a.anisotropy>1||i.get(a).__currentAnisotropy){const C=t.get("EXT_texture_filter_anisotropic");e.texParameterf(p,C.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(a.anisotropy,o.getMaxAnisotropy())),i.get(a).__currentAnisotropy=a.anisotropy}}}function Ke(p,a){let C=!1;p.__webglInit===void 0&&(p.__webglInit=!0,a.addEventListener("dispose",O));const y=a.source;let G=x.get(y);G===void 0&&(G={},x.set(y,G));const ie=Z(a);if(ie!==p.__cacheKey){G[ie]===void 0&&(G[ie]={texture:e.createTexture(),usedTimes:0},l.memory.textures++,C=!0),G[ie].usedTimes++;const se=G[p.__cacheKey];se!==void 0&&(G[p.__cacheKey].usedTimes--,se.usedTimes===0&&F(a)),p.__cacheKey=ie,p.__webglTexture=G[ie].texture}return C}function z(p,a,C){return Math.floor(Math.floor(p/C)/a)}function J(p,a,C,y){const ie=p.updateRanges;if(ie.length===0)n.texSubImage2D(e.TEXTURE_2D,0,0,0,a.width,a.height,C,y,a.data);else{ie.sort((Ce,ge)=>Ce.start-ge.start);let se=0;for(let Ce=1;Ce<ie.length;Ce++){const ge=ie[se],ce=ie[Ce],Pe=ge.start+ge.count,Le=z(ce.start,a.width,4),Ie=z(ge.start,a.width,4);ce.start<=Pe+1&&Le===Ie&&z(ce.start+ce.count-1,a.width,4)===Le?ge.count=Math.max(ge.count,ce.start+ce.count-ge.start):(++se,ie[se]=ce)}ie.length=se+1;const V=n.getParameter(e.UNPACK_ROW_LENGTH),K=n.getParameter(e.UNPACK_SKIP_PIXELS),le=n.getParameter(e.UNPACK_SKIP_ROWS);n.pixelStorei(e.UNPACK_ROW_LENGTH,a.width);for(let Ce=0,ge=ie.length;Ce<ge;Ce++){const ce=ie[Ce],Pe=Math.floor(ce.start/4),Le=Math.ceil(ce.count/4),Ie=Pe%a.width,A=Math.floor(Pe/a.width),fe=Le,X=1;n.pixelStorei(e.UNPACK_SKIP_PIXELS,Ie),n.pixelStorei(e.UNPACK_SKIP_ROWS,A),n.texSubImage2D(e.TEXTURE_2D,0,Ie,A,fe,X,C,y,a.data)}p.clearUpdateRanges(),n.pixelStorei(e.UNPACK_ROW_LENGTH,V),n.pixelStorei(e.UNPACK_SKIP_PIXELS,K),n.pixelStorei(e.UNPACK_SKIP_ROWS,le)}}function Re(p,a,C){let y=e.TEXTURE_2D;(a.isDataArrayTexture||a.isCompressedArrayTexture)&&(y=e.TEXTURE_2D_ARRAY),a.isData3DTexture&&(y=e.TEXTURE_3D);const G=Ke(p,a),ie=a.source;n.bindTexture(y,p.__webglTexture,e.TEXTURE0+C);const se=i.get(ie);if(ie.version!==se.__version||G===!0){if(n.activeTexture(e.TEXTURE0+C),(typeof ImageBitmap<"u"&&a.image instanceof ImageBitmap)===!1){const X=dt.getPrimaries(dt.workingColorSpace),de=a.colorSpace===sn?null:dt.getPrimaries(a.colorSpace),Se=a.colorSpace===sn||X===de?e.NONE:e.BROWSER_DEFAULT_WEBGL;n.pixelStorei(e.UNPACK_FLIP_Y_WEBGL,a.flipY),n.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,a.premultiplyAlpha),n.pixelStorei(e.UNPACK_COLORSPACE_CONVERSION_WEBGL,Se)}n.pixelStorei(e.UNPACK_ALIGNMENT,a.unpackAlignment);let K=h(a.image,!1,o.maxTextureSize);K=Et(a,K);const le=r.convert(a.format,a.colorSpace),Ce=r.convert(a.type);let ge=g(a.internalFormat,le,Ce,a.normalized,a.colorSpace,a.isVideoTexture);Ye(y,a);let ce;const Pe=a.mipmaps,Le=a.isVideoTexture!==!0,Ie=se.__version===void 0||G===!0,A=ie.dataReady,fe=S(a,K);if(a.isDepthTexture)ge=b(a.format===cn,a.type),Ie&&(Le?n.texStorage2D(e.TEXTURE_2D,1,ge,K.width,K.height):n.texImage2D(e.TEXTURE_2D,0,ge,K.width,K.height,0,le,Ce,null));else if(a.isDataTexture)if(Pe.length>0){Le&&Ie&&n.texStorage2D(e.TEXTURE_2D,fe,ge,Pe[0].width,Pe[0].height);for(let X=0,de=Pe.length;X<de;X++)ce=Pe[X],Le?A&&n.texSubImage2D(e.TEXTURE_2D,X,0,0,ce.width,ce.height,le,Ce,ce.data):n.texImage2D(e.TEXTURE_2D,X,ge,ce.width,ce.height,0,le,Ce,ce.data);a.generateMipmaps=!1}else Le?(Ie&&n.texStorage2D(e.TEXTURE_2D,fe,ge,K.width,K.height),A&&J(a,K,le,Ce)):n.texImage2D(e.TEXTURE_2D,0,ge,K.width,K.height,0,le,Ce,K.data);else if(a.isCompressedTexture)if(a.isCompressedArrayTexture){Le&&Ie&&n.texStorage3D(e.TEXTURE_2D_ARRAY,fe,ge,Pe[0].width,Pe[0].height,K.depth);for(let X=0,de=Pe.length;X<de;X++)if(ce=Pe[X],a.format!==zt)if(le!==null)if(Le){if(A)if(a.layerUpdates.size>0){const Se=Aa(ce.width,ce.height,a.format,a.type);for(const ee of a.layerUpdates){const d=ce.data.subarray(ee*Se/ce.data.BYTES_PER_ELEMENT,(ee+1)*Se/ce.data.BYTES_PER_ELEMENT);n.compressedTexSubImage3D(e.TEXTURE_2D_ARRAY,X,0,0,ee,ce.width,ce.height,1,le,d)}}else n.compressedTexSubImage3D(e.TEXTURE_2D_ARRAY,X,0,0,0,ce.width,ce.height,K.depth,le,ce.data)}else n.compressedTexImage3D(e.TEXTURE_2D_ARRAY,X,ge,ce.width,ce.height,K.depth,0,ce.data,0,0);else je("WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()");else Le?A&&n.texSubImage3D(e.TEXTURE_2D_ARRAY,X,0,0,0,ce.width,ce.height,K.depth,le,Ce,ce.data):n.texImage3D(e.TEXTURE_2D_ARRAY,X,ge,ce.width,ce.height,K.depth,0,le,Ce,ce.data);a.layerUpdates.size>0&&a.clearLayerUpdates()}else{Le&&Ie&&n.texStorage2D(e.TEXTURE_2D,fe,ge,Pe[0].width,Pe[0].height);for(let X=0,de=Pe.length;X<de;X++)ce=Pe[X],a.format!==zt?le!==null?Le?A&&n.compressedTexSubImage2D(e.TEXTURE_2D,X,0,0,ce.width,ce.height,le,ce.data):n.compressedTexImage2D(e.TEXTURE_2D,X,ge,ce.width,ce.height,0,ce.data):je("WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):Le?A&&n.texSubImage2D(e.TEXTURE_2D,X,0,0,ce.width,ce.height,le,Ce,ce.data):n.texImage2D(e.TEXTURE_2D,X,ge,ce.width,ce.height,0,le,Ce,ce.data)}else if(a.isDataArrayTexture)if(Le){if(Ie&&n.texStorage3D(e.TEXTURE_2D_ARRAY,fe,ge,K.width,K.height,K.depth),A)if(a.layerUpdates.size>0){const X=Aa(K.width,K.height,a.format,a.type);for(const de of a.layerUpdates){const Se=K.data.subarray(de*X/K.data.BYTES_PER_ELEMENT,(de+1)*X/K.data.BYTES_PER_ELEMENT);n.texSubImage3D(e.TEXTURE_2D_ARRAY,0,0,0,de,K.width,K.height,1,le,Ce,Se)}a.clearLayerUpdates()}else n.texSubImage3D(e.TEXTURE_2D_ARRAY,0,0,0,0,K.width,K.height,K.depth,le,Ce,K.data)}else n.texImage3D(e.TEXTURE_2D_ARRAY,0,ge,K.width,K.height,K.depth,0,le,Ce,K.data);else if(a.isData3DTexture)Le?(Ie&&n.texStorage3D(e.TEXTURE_3D,fe,ge,K.width,K.height,K.depth),A&&n.texSubImage3D(e.TEXTURE_3D,0,0,0,0,K.width,K.height,K.depth,le,Ce,K.data)):n.texImage3D(e.TEXTURE_3D,0,ge,K.width,K.height,K.depth,0,le,Ce,K.data);else if(a.isFramebufferTexture){if(Ie)if(Le)n.texStorage2D(e.TEXTURE_2D,fe,ge,K.width,K.height);else{let X=K.width,de=K.height;for(let Se=0;Se<fe;Se++)n.texImage2D(e.TEXTURE_2D,Se,ge,X,de,0,le,Ce,null),X>>=1,de>>=1}}else if(a.isHTMLTexture){if("texElementImage2D"in e){const X=e.canvas;if(X.hasAttribute("layoutsubtree")||X.setAttribute("layoutsubtree","true"),K.parentNode!==X){X.appendChild(K),P.add(a),X.onpaint=de=>{const Se=de.changedElements;for(const ee of P)Se.includes(ee.image)&&(ee.needsUpdate=!0)},X.requestPaint();return}if(e.texElementImage2D.length===3)e.texElementImage2D(e.TEXTURE_2D,e.RGBA8,K);else{const Se=e.RGBA,ee=e.RGBA,d=e.UNSIGNED_BYTE;e.texElementImage2D(e.TEXTURE_2D,0,Se,ee,d,K)}e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE)}}else if(Pe.length>0){if(Le&&Ie){const X=Xe(Pe[0]);n.texStorage2D(e.TEXTURE_2D,fe,ge,X.width,X.height)}for(let X=0,de=Pe.length;X<de;X++)ce=Pe[X],Le?A&&n.texSubImage2D(e.TEXTURE_2D,X,0,0,le,Ce,ce):n.texImage2D(e.TEXTURE_2D,X,ge,le,Ce,ce);a.generateMipmaps=!1}else if(Le){if(Ie){const X=Xe(K);n.texStorage2D(e.TEXTURE_2D,fe,ge,X.width,X.height)}A&&n.texSubImage2D(e.TEXTURE_2D,0,0,0,le,Ce,K)}else n.texImage2D(e.TEXTURE_2D,0,ge,le,Ce,K);c(a)&&U(y),se.__version=ie.version,a.onUpdate&&a.onUpdate(a)}p.__version=a.version}function Ne(p,a,C){if(a.image.length!==6)return;const y=Ke(p,a),G=a.source;n.bindTexture(e.TEXTURE_CUBE_MAP,p.__webglTexture,e.TEXTURE0+C);const ie=i.get(G);if(G.version!==ie.__version||y===!0){n.activeTexture(e.TEXTURE0+C);const se=dt.getPrimaries(dt.workingColorSpace),V=a.colorSpace===sn?null:dt.getPrimaries(a.colorSpace),K=a.colorSpace===sn||se===V?e.NONE:e.BROWSER_DEFAULT_WEBGL;n.pixelStorei(e.UNPACK_FLIP_Y_WEBGL,a.flipY),n.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,a.premultiplyAlpha),n.pixelStorei(e.UNPACK_ALIGNMENT,a.unpackAlignment),n.pixelStorei(e.UNPACK_COLORSPACE_CONVERSION_WEBGL,K);const le=a.isCompressedTexture||a.image[0].isCompressedTexture,Ce=a.image[0]&&a.image[0].isDataTexture,ge=[];for(let ee=0;ee<6;ee++)!le&&!Ce?ge[ee]=h(a.image[ee],!0,o.maxCubemapSize):ge[ee]=Ce?a.image[ee].image:a.image[ee],ge[ee]=Et(a,ge[ee]);const ce=ge[0],Pe=r.convert(a.format,a.colorSpace),Le=r.convert(a.type),Ie=g(a.internalFormat,Pe,Le,a.normalized,a.colorSpace),A=a.isVideoTexture!==!0,fe=ie.__version===void 0||y===!0,X=G.dataReady;let de=S(a,ce);Ye(e.TEXTURE_CUBE_MAP,a);let Se;if(le){A&&fe&&n.texStorage2D(e.TEXTURE_CUBE_MAP,de,Ie,ce.width,ce.height);for(let ee=0;ee<6;ee++){Se=ge[ee].mipmaps;for(let d=0;d<Se.length;d++){const v=Se[d];a.format!==zt?Pe!==null?A?X&&n.compressedTexSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+ee,d,0,0,v.width,v.height,Pe,v.data):n.compressedTexImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+ee,d,Ie,v.width,v.height,0,v.data):je("WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()"):A?X&&n.texSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+ee,d,0,0,v.width,v.height,Pe,Le,v.data):n.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+ee,d,Ie,v.width,v.height,0,Pe,Le,v.data)}}}else{if(Se=a.mipmaps,A&&fe){Se.length>0&&de++;const ee=Xe(ge[0]);n.texStorage2D(e.TEXTURE_CUBE_MAP,de,Ie,ee.width,ee.height)}for(let ee=0;ee<6;ee++)if(Ce){A?X&&n.texSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+ee,0,0,0,ge[ee].width,ge[ee].height,Pe,Le,ge[ee].data):n.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+ee,0,Ie,ge[ee].width,ge[ee].height,0,Pe,Le,ge[ee].data);for(let d=0;d<Se.length;d++){const at=Se[d].image[ee].image;A?X&&n.texSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+ee,d+1,0,0,at.width,at.height,Pe,Le,at.data):n.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+ee,d+1,Ie,at.width,at.height,0,Pe,Le,at.data)}}else{A?X&&n.texSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+ee,0,0,0,Pe,Le,ge[ee]):n.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+ee,0,Ie,Pe,Le,ge[ee]);for(let d=0;d<Se.length;d++){const v=Se[d];A?X&&n.texSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+ee,d+1,0,0,Pe,Le,v.image[ee]):n.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+ee,d+1,Ie,Pe,Le,v.image[ee])}}}c(a)&&U(e.TEXTURE_CUBE_MAP),ie.__version=G.version,a.onUpdate&&a.onUpdate(a)}p.__version=a.version}function Te(p,a,C,y,G,ie){const se=r.convert(C.format,C.colorSpace),V=r.convert(C.type),K=g(C.internalFormat,se,V,C.normalized,C.colorSpace),le=i.get(a),Ce=i.get(C);if(Ce.__renderTarget=a,!le.__hasExternalTextures){const ge=Math.max(1,a.width>>ie),ce=Math.max(1,a.height>>ie);G===e.TEXTURE_3D||G===e.TEXTURE_2D_ARRAY?n.texImage3D(G,ie,K,ge,ce,a.depth,0,se,V,null):n.texImage2D(G,ie,K,ge,ce,0,se,V,null)}n.bindFramebuffer(e.FRAMEBUFFER,p),ut(a)?u.framebufferTexture2DMultisampleEXT(e.FRAMEBUFFER,y,G,Ce.__webglTexture,0,st(a)):(G===e.TEXTURE_2D||G>=e.TEXTURE_CUBE_MAP_POSITIVE_X&&G<=e.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&e.framebufferTexture2D(e.FRAMEBUFFER,y,G,Ce.__webglTexture,ie),n.bindFramebuffer(e.FRAMEBUFFER,null)}function Ve(p,a,C){if(e.bindRenderbuffer(e.RENDERBUFFER,p),a.depthBuffer){const y=a.depthTexture,G=y&&y.isDepthTexture?y.type:null,ie=b(a.stencilBuffer,G),se=a.stencilBuffer?e.DEPTH_STENCIL_ATTACHMENT:e.DEPTH_ATTACHMENT;ut(a)?u.renderbufferStorageMultisampleEXT(e.RENDERBUFFER,st(a),ie,a.width,a.height):C?e.renderbufferStorageMultisample(e.RENDERBUFFER,st(a),ie,a.width,a.height):e.renderbufferStorage(e.RENDERBUFFER,ie,a.width,a.height),e.framebufferRenderbuffer(e.FRAMEBUFFER,se,e.RENDERBUFFER,p)}else{const y=a.textures;for(let G=0;G<y.length;G++){const ie=y[G],se=r.convert(ie.format,ie.colorSpace),V=r.convert(ie.type),K=g(ie.internalFormat,se,V,ie.normalized,ie.colorSpace);ut(a)?u.renderbufferStorageMultisampleEXT(e.RENDERBUFFER,st(a),K,a.width,a.height):C?e.renderbufferStorageMultisample(e.RENDERBUFFER,st(a),K,a.width,a.height):e.renderbufferStorage(e.RENDERBUFFER,K,a.width,a.height)}}e.bindRenderbuffer(e.RENDERBUFFER,null)}function ht(p,a,C){const y=a.isWebGLCubeRenderTarget===!0;if(n.bindFramebuffer(e.FRAMEBUFFER,p),!(a.depthTexture&&a.depthTexture.isDepthTexture))throw new Error("THREE.WebGLTextures: renderTarget.depthTexture must be an instance of THREE.DepthTexture.");const G=i.get(a.depthTexture);if(G.__renderTarget=a,(!G.__webglTexture||a.depthTexture.image.width!==a.width||a.depthTexture.image.height!==a.height)&&(a.depthTexture.image.width=a.width,a.depthTexture.image.height=a.height,a.depthTexture.needsUpdate=!0),y){if(G.__webglInit===void 0&&(G.__webglInit=!0,a.depthTexture.addEventListener("dispose",O)),G.__webglTexture===void 0){G.__webglTexture=e.createTexture(),n.bindTexture(e.TEXTURE_CUBE_MAP,G.__webglTexture),Ye(e.TEXTURE_CUBE_MAP,a.depthTexture);const le=r.convert(a.depthTexture.format),Ce=r.convert(a.depthTexture.type);let ge;a.depthTexture.format===mn?ge=e.DEPTH_COMPONENT24:a.depthTexture.format===cn&&(ge=e.DEPTH24_STENCIL8);for(let ce=0;ce<6;ce++)e.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+ce,0,ge,a.width,a.height,0,le,Ce,null)}}else ae(a.depthTexture,0);const ie=G.__webglTexture,se=st(a),V=y?e.TEXTURE_CUBE_MAP_POSITIVE_X+C:e.TEXTURE_2D,K=a.depthTexture.format===cn?e.DEPTH_STENCIL_ATTACHMENT:e.DEPTH_ATTACHMENT;if(a.depthTexture.format===mn)ut(a)?u.framebufferTexture2DMultisampleEXT(e.FRAMEBUFFER,K,V,ie,0,se):e.framebufferTexture2D(e.FRAMEBUFFER,K,V,ie,0);else if(a.depthTexture.format===cn)ut(a)?u.framebufferTexture2DMultisampleEXT(e.FRAMEBUFFER,K,V,ie,0,se):e.framebufferTexture2D(e.FRAMEBUFFER,K,V,ie,0);else throw new Error("THREE.WebGLTextures: Unknown depthTexture format.")}function Be(p){const a=i.get(p),C=p.isWebGLCubeRenderTarget===!0;if(a.__boundDepthTexture!==p.depthTexture){const y=p.depthTexture;if(a.__depthDisposeCallback&&a.__depthDisposeCallback(),y){const G=()=>{delete a.__boundDepthTexture,delete a.__depthDisposeCallback,y.removeEventListener("dispose",G)};y.addEventListener("dispose",G),a.__depthDisposeCallback=G}a.__boundDepthTexture=y}if(p.depthTexture&&!a.__autoAllocateDepthBuffer)if(C)for(let y=0;y<6;y++)ht(a.__webglFramebuffer[y],p,y);else{const y=p.texture.mipmaps;y&&y.length>0?ht(a.__webglFramebuffer[0],p,0):ht(a.__webglFramebuffer,p,0)}else if(C){a.__webglDepthbuffer=[];for(let y=0;y<6;y++)if(n.bindFramebuffer(e.FRAMEBUFFER,a.__webglFramebuffer[y]),a.__webglDepthbuffer[y]===void 0)a.__webglDepthbuffer[y]=e.createRenderbuffer(),Ve(a.__webglDepthbuffer[y],p,!1);else{const G=p.stencilBuffer?e.DEPTH_STENCIL_ATTACHMENT:e.DEPTH_ATTACHMENT,ie=a.__webglDepthbuffer[y];e.bindRenderbuffer(e.RENDERBUFFER,ie),e.framebufferRenderbuffer(e.FRAMEBUFFER,G,e.RENDERBUFFER,ie)}}else{const y=p.texture.mipmaps;if(y&&y.length>0?n.bindFramebuffer(e.FRAMEBUFFER,a.__webglFramebuffer[0]):n.bindFramebuffer(e.FRAMEBUFFER,a.__webglFramebuffer),a.__webglDepthbuffer===void 0)a.__webglDepthbuffer=e.createRenderbuffer(),Ve(a.__webglDepthbuffer,p,!1);else{const G=p.stencilBuffer?e.DEPTH_STENCIL_ATTACHMENT:e.DEPTH_ATTACHMENT,ie=a.__webglDepthbuffer;e.bindRenderbuffer(e.RENDERBUFFER,ie),e.framebufferRenderbuffer(e.FRAMEBUFFER,G,e.RENDERBUFFER,ie)}}n.bindFramebuffer(e.FRAMEBUFFER,null)}function ke(p,a,C){const y=i.get(p);a!==void 0&&Te(y.__webglFramebuffer,p,p.texture,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,0),C!==void 0&&Be(p)}function Je(p){const a=p.texture,C=i.get(p),y=i.get(a);p.addEventListener("dispose",f);const G=p.textures,ie=p.isWebGLCubeRenderTarget===!0,se=G.length>1;if(se||(y.__webglTexture===void 0&&(y.__webglTexture=e.createTexture()),y.__version=a.version,l.memory.textures++),ie){C.__webglFramebuffer=[];for(let V=0;V<6;V++)if(a.mipmaps&&a.mipmaps.length>0){C.__webglFramebuffer[V]=[];for(let K=0;K<a.mipmaps.length;K++)C.__webglFramebuffer[V][K]=e.createFramebuffer()}else C.__webglFramebuffer[V]=e.createFramebuffer()}else{if(a.mipmaps&&a.mipmaps.length>0){C.__webglFramebuffer=[];for(let V=0;V<a.mipmaps.length;V++)C.__webglFramebuffer[V]=e.createFramebuffer()}else C.__webglFramebuffer=e.createFramebuffer();if(se)for(let V=0,K=G.length;V<K;V++){const le=i.get(G[V]);le.__webglTexture===void 0&&(le.__webglTexture=e.createTexture(),l.memory.textures++)}if(p.samples>0&&ut(p)===!1){C.__webglMultisampledFramebuffer=e.createFramebuffer(),C.__webglColorRenderbuffer=[],n.bindFramebuffer(e.FRAMEBUFFER,C.__webglMultisampledFramebuffer);for(let V=0;V<G.length;V++){const K=G[V];C.__webglColorRenderbuffer[V]=e.createRenderbuffer(),e.bindRenderbuffer(e.RENDERBUFFER,C.__webglColorRenderbuffer[V]);const le=r.convert(K.format,K.colorSpace),Ce=r.convert(K.type),ge=g(K.internalFormat,le,Ce,K.normalized,K.colorSpace,p.isXRRenderTarget===!0),ce=st(p);e.renderbufferStorageMultisample(e.RENDERBUFFER,ce,ge,p.width,p.height),e.framebufferRenderbuffer(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0+V,e.RENDERBUFFER,C.__webglColorRenderbuffer[V])}e.bindRenderbuffer(e.RENDERBUFFER,null),p.depthBuffer&&(C.__webglDepthRenderbuffer=e.createRenderbuffer(),Ve(C.__webglDepthRenderbuffer,p,!0)),n.bindFramebuffer(e.FRAMEBUFFER,null)}}if(ie){n.bindTexture(e.TEXTURE_CUBE_MAP,y.__webglTexture),Ye(e.TEXTURE_CUBE_MAP,a);for(let V=0;V<6;V++)if(a.mipmaps&&a.mipmaps.length>0)for(let K=0;K<a.mipmaps.length;K++)Te(C.__webglFramebuffer[V][K],p,a,e.COLOR_ATTACHMENT0,e.TEXTURE_CUBE_MAP_POSITIVE_X+V,K);else Te(C.__webglFramebuffer[V],p,a,e.COLOR_ATTACHMENT0,e.TEXTURE_CUBE_MAP_POSITIVE_X+V,0);c(a)&&U(e.TEXTURE_CUBE_MAP),n.unbindTexture()}else if(se){for(let V=0,K=G.length;V<K;V++){const le=G[V],Ce=i.get(le);let ge=e.TEXTURE_2D;(p.isWebGL3DRenderTarget||p.isWebGLArrayRenderTarget)&&(ge=p.isWebGL3DRenderTarget?e.TEXTURE_3D:e.TEXTURE_2D_ARRAY),n.bindTexture(ge,Ce.__webglTexture),Ye(ge,le),Te(C.__webglFramebuffer,p,le,e.COLOR_ATTACHMENT0+V,ge,0),c(le)&&U(ge)}n.unbindTexture()}else{let V=e.TEXTURE_2D;if((p.isWebGL3DRenderTarget||p.isWebGLArrayRenderTarget)&&(V=p.isWebGL3DRenderTarget?e.TEXTURE_3D:e.TEXTURE_2D_ARRAY),n.bindTexture(V,y.__webglTexture),Ye(V,a),a.mipmaps&&a.mipmaps.length>0)for(let K=0;K<a.mipmaps.length;K++)Te(C.__webglFramebuffer[K],p,a,e.COLOR_ATTACHMENT0,V,K);else Te(C.__webglFramebuffer,p,a,e.COLOR_ATTACHMENT0,V,0);c(a)&&U(V),n.unbindTexture()}p.depthBuffer&&Be(p)}function He(p){const a=p.textures;for(let C=0,y=a.length;C<y;C++){const G=a[C];if(c(G)){const ie=Y(p),se=i.get(G).__webglTexture;n.bindTexture(ie,se),U(ie),n.unbindTexture()}}}const it=[],mt=[];function Tt(p){if(p.samples>0){if(ut(p)===!1){const a=p.textures,C=p.width,y=p.height;let G=e.COLOR_BUFFER_BIT;const ie=p.stencilBuffer?e.DEPTH_STENCIL_ATTACHMENT:e.DEPTH_ATTACHMENT,se=i.get(p),V=a.length>1;if(V)for(let le=0;le<a.length;le++)n.bindFramebuffer(e.FRAMEBUFFER,se.__webglMultisampledFramebuffer),e.framebufferRenderbuffer(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0+le,e.RENDERBUFFER,null),n.bindFramebuffer(e.FRAMEBUFFER,se.__webglFramebuffer),e.framebufferTexture2D(e.DRAW_FRAMEBUFFER,e.COLOR_ATTACHMENT0+le,e.TEXTURE_2D,null,0);n.bindFramebuffer(e.READ_FRAMEBUFFER,se.__webglMultisampledFramebuffer);const K=p.texture.mipmaps;K&&K.length>0?n.bindFramebuffer(e.DRAW_FRAMEBUFFER,se.__webglFramebuffer[0]):n.bindFramebuffer(e.DRAW_FRAMEBUFFER,se.__webglFramebuffer);for(let le=0;le<a.length;le++){if(p.resolveDepthBuffer&&(p.depthBuffer&&(G|=e.DEPTH_BUFFER_BIT),p.stencilBuffer&&p.resolveStencilBuffer&&(G|=e.STENCIL_BUFFER_BIT)),V){e.framebufferRenderbuffer(e.READ_FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.RENDERBUFFER,se.__webglColorRenderbuffer[le]);const Ce=i.get(a[le]).__webglTexture;e.framebufferTexture2D(e.DRAW_FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,Ce,0)}e.blitFramebuffer(0,0,C,y,0,0,C,y,G,e.NEAREST),T===!0&&(it.length=0,mt.length=0,it.push(e.COLOR_ATTACHMENT0+le),p.depthBuffer&&p.storeMultisampledDepthBuffer===!1&&(it.push(ie),mt.push(ie),e.invalidateFramebuffer(e.DRAW_FRAMEBUFFER,mt)),e.invalidateFramebuffer(e.READ_FRAMEBUFFER,it))}if(n.bindFramebuffer(e.READ_FRAMEBUFFER,null),n.bindFramebuffer(e.DRAW_FRAMEBUFFER,null),V)for(let le=0;le<a.length;le++){n.bindFramebuffer(e.FRAMEBUFFER,se.__webglMultisampledFramebuffer),e.framebufferRenderbuffer(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0+le,e.RENDERBUFFER,se.__webglColorRenderbuffer[le]);const Ce=i.get(a[le]).__webglTexture;n.bindFramebuffer(e.FRAMEBUFFER,se.__webglFramebuffer),e.framebufferTexture2D(e.DRAW_FRAMEBUFFER,e.COLOR_ATTACHMENT0+le,e.TEXTURE_2D,Ce,0)}n.bindFramebuffer(e.DRAW_FRAMEBUFFER,se.__webglMultisampledFramebuffer)}else if(p.depthBuffer&&p.storeMultisampledDepthBuffer===!1&&T){const a=p.stencilBuffer?e.DEPTH_STENCIL_ATTACHMENT:e.DEPTH_ATTACHMENT;e.invalidateFramebuffer(e.DRAW_FRAMEBUFFER,[a])}}}function st(p){return Math.min(o.maxSamples,p.samples)}function ut(p){const a=i.get(p);return p.samples>0&&t.has("WEBGL_multisampled_render_to_texture")===!0&&a.__useRenderToTexture!==!1}function R(p){const a=l.render.frame;I.get(p)!==a&&(I.set(p,a),p.update())}function Et(p,a){const C=p.colorSpace,y=p.format,G=p.type;return p.isCompressedTexture===!0||p.isVideoTexture===!0||C!==Pr&&C!==sn&&(dt.getTransfer(C)===ot?(y!==zt||G!==Ht)&&je("WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType."):ct("WebGLTextures: Unsupported texture color space:",C)),a}function Xe(p){return typeof HTMLImageElement<"u"&&p instanceof HTMLImageElement?(_.width=p.naturalWidth||p.width,_.height=p.naturalHeight||p.height):typeof VideoFrame<"u"&&p instanceof VideoFrame?(_.width=p.displayWidth,_.height=p.displayHeight):(_.width=p.width,_.height=p.height),_}this.allocateTextureUnit=$,this.resetTextureUnits=j,this.getTextureUnits=w,this.setTextureUnits=q,this.setTexture2D=ae,this.setTexture2DArray=Q,this.setTexture3D=te,this.setTextureCube=ne,this.rebindTextures=ke,this.setupRenderTarget=Je,this.updateRenderTargetMipmap=He,this.updateMultisampleRenderTarget=Tt,this.setupDepthRenderbuffer=Be,this.setupFrameBufferTexture=Te,this.useMultisampledRTT=ut,this.isReversedDepthBuffer=function(){return n.buffers.depth.getReversed()}}function Du(e,t){function n(i,o=sn){let r;const l=dt.getTransfer(o);if(i===Ht)return e.UNSIGNED_BYTE;if(i===ur)return e.UNSIGNED_SHORT_4_4_4_4;if(i===hr)return e.UNSIGNED_SHORT_5_5_5_1;if(i===os)return e.UNSIGNED_INT_5_9_9_9_REV;if(i===ss)return e.UNSIGNED_INT_10F_11F_11F_REV;if(i===ls)return e.BYTE;if(i===cs)return e.SHORT;if(i===kn)return e.UNSIGNED_SHORT;if(i===vr)return e.INT;if(i===en)return e.UNSIGNED_INT;if(i===jt)return e.FLOAT;if(i===Xt)return e.HALF_FLOAT;if(i===fs)return e.ALPHA;if(i===ds)return e.RGB;if(i===zt)return e.RGBA;if(i===mn)return e.DEPTH_COMPONENT;if(i===cn)return e.DEPTH_STENCIL;if(i===us)return e.RED;if(i===dr)return e.RED_INTEGER;if(i===pn)return e.RG;if(i===fr)return e.RG_INTEGER;if(i===cr)return e.RGBA_INTEGER;if(i===Jn||i===$n||i===ei||i===ti)if(l===ot)if(r=t.get("WEBGL_compressed_texture_s3tc_srgb"),r!==null){if(i===Jn)return r.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(i===$n)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(i===ei)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(i===ti)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(r=t.get("WEBGL_compressed_texture_s3tc"),r!==null){if(i===Jn)return r.COMPRESSED_RGB_S3TC_DXT1_EXT;if(i===$n)return r.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(i===ei)return r.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(i===ti)return r.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(i===Zi||i===ji||i===Qi||i===Ji)if(r=t.get("WEBGL_compressed_texture_pvrtc"),r!==null){if(i===Zi)return r.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(i===ji)return r.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(i===Qi)return r.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(i===Ji)return r.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(i===$i||i===ea||i===ta||i===na||i===ia||i===mi||i===aa)if(r=t.get("WEBGL_compressed_texture_etc"),r!==null){if(i===$i||i===ea)return l===ot?r.COMPRESSED_SRGB8_ETC2:r.COMPRESSED_RGB8_ETC2;if(i===ta)return l===ot?r.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:r.COMPRESSED_RGBA8_ETC2_EAC;if(i===na)return r.COMPRESSED_R11_EAC;if(i===ia)return r.COMPRESSED_SIGNED_R11_EAC;if(i===mi)return r.COMPRESSED_RG11_EAC;if(i===aa)return r.COMPRESSED_SIGNED_RG11_EAC}else return null;if(i===ra||i===oa||i===sa||i===la||i===ca||i===fa||i===da||i===ua||i===ha||i===pa||i===ma||i===_a||i===ga||i===va)if(r=t.get("WEBGL_compressed_texture_astc"),r!==null){if(i===ra)return l===ot?r.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:r.COMPRESSED_RGBA_ASTC_4x4_KHR;if(i===oa)return l===ot?r.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:r.COMPRESSED_RGBA_ASTC_5x4_KHR;if(i===sa)return l===ot?r.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:r.COMPRESSED_RGBA_ASTC_5x5_KHR;if(i===la)return l===ot?r.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:r.COMPRESSED_RGBA_ASTC_6x5_KHR;if(i===ca)return l===ot?r.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:r.COMPRESSED_RGBA_ASTC_6x6_KHR;if(i===fa)return l===ot?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:r.COMPRESSED_RGBA_ASTC_8x5_KHR;if(i===da)return l===ot?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:r.COMPRESSED_RGBA_ASTC_8x6_KHR;if(i===ua)return l===ot?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:r.COMPRESSED_RGBA_ASTC_8x8_KHR;if(i===ha)return l===ot?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:r.COMPRESSED_RGBA_ASTC_10x5_KHR;if(i===pa)return l===ot?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:r.COMPRESSED_RGBA_ASTC_10x6_KHR;if(i===ma)return l===ot?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:r.COMPRESSED_RGBA_ASTC_10x8_KHR;if(i===_a)return l===ot?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:r.COMPRESSED_RGBA_ASTC_10x10_KHR;if(i===ga)return l===ot?r.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:r.COMPRESSED_RGBA_ASTC_12x10_KHR;if(i===va)return l===ot?r.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:r.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(i===Sa||i===Ea||i===Ma)if(r=t.get("EXT_texture_compression_bptc"),r!==null){if(i===Sa)return l===ot?r.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:r.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(i===Ea)return r.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(i===Ma)return r.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(i===xa||i===Ta||i===_i||i===ba)if(r=t.get("EXT_texture_compression_rgtc"),r!==null){if(i===xa)return r.COMPRESSED_RED_RGTC1_EXT;if(i===Ta)return r.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(i===_i)return r.COMPRESSED_RED_GREEN_RGTC2_EXT;if(i===ba)return r.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;return i===Pn?e.UNSIGNED_INT_24_8:e[i]!==void 0?e[i]:null}return{convert:n}}const Uu=`
void main() {

	gl_Position = vec4( position, 1.0 );

}`,yu=`
uniform sampler2DArray depthColor;
uniform float depthWidth;
uniform float depthHeight;

void main() {

	vec2 coord = vec2( gl_FragCoord.x / depthWidth, gl_FragCoord.y / depthHeight );

	if ( coord.x >= 1.0 ) {

		gl_FragDepth = texture( depthColor, vec3( coord.x - 1.0, coord.y, 1 ) ).r;

	} else {

		gl_FragDepth = texture( depthColor, vec3( coord.x, coord.y, 0 ) ).r;

	}

}`;class Iu{constructor(){this.texture=null,this.mesh=null,this.depthNear=0,this.depthFar=0}init(t,n){if(this.texture===null){const i=new gr(t.texture);(t.depthNear!==n.depthNear||t.depthFar!==n.depthFar)&&(this.depthNear=t.depthNear,this.depthFar=t.depthFar),this.texture=i}}getMesh(t){if(this.texture!==null&&this.mesh===null){const n=t.cameras[0].viewport,i=new Vt({vertexShader:Uu,fragmentShader:yu,uniforms:{depthColor:{value:this.texture},depthWidth:{value:n.z},depthHeight:{value:n.w}}});this.mesh=new yt(new pr(20,20),i)}return this.mesh}reset(){this.texture=null,this.mesh=null}getDepthTexture(){return this.texture}}class Nu extends zo{constructor(t,n){super();const i=this;let o=null,r=1,l=null,u="local-floor",T=1,_=null,I=null,P=null,m=null,x=null,N=null;const W=typeof XRWebGLBinding<"u",h=new Iu,c={},U=n.getContextAttributes();let Y=null,g=null;const b=[],S=[],O=new tt;let f=null,E=null;const F=new Fn;F.viewport=new wt;const H=new Fn;H.viewport=new wt;const k=[F,H],j=new Wo;let w=null,q=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(z){let J=b[z];return J===void 0&&(J=new Qn,b[z]=J),J.getTargetRaySpace()},this.getControllerGrip=function(z){let J=b[z];return J===void 0&&(J=new Qn,b[z]=J),J.getGripSpace()},this.getHand=function(z){let J=b[z];return J===void 0&&(J=new Qn,b[z]=J),J.getHandSpace()};function $(z){const J=S.indexOf(z.inputSource);if(J===-1)return;const Re=b[J];Re!==void 0&&(Re.update(z.inputSource,z.frame,_||l),Re.dispatchEvent({type:z.type,data:z.inputSource}))}function Z(){o.removeEventListener("select",$),o.removeEventListener("selectstart",$),o.removeEventListener("selectend",$),o.removeEventListener("squeeze",$),o.removeEventListener("squeezestart",$),o.removeEventListener("squeezeend",$),o.removeEventListener("end",Z),o.removeEventListener("inputsourceschange",ae);for(let z=0;z<b.length;z++){const J=S[z];J!==null&&(S[z]=null,b[z].disconnect(J))}w=null,q=null,h.reset();for(const z in c)delete c[z];if(t.setRenderTarget(Y),x=null,m=null,P=null,o=null,g=null,Ke.stop(),i.isPresenting=!1,t.setPixelRatio(f),t.setSize(O.width,O.height,!1),E!==null){const z=E.camera;z.fov=E.fov,z.zoom=E.zoom,z.updateProjectionMatrix(),E=null}i.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function(z){r=z,i.isPresenting===!0&&je("WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function(z){u=z,i.isPresenting===!0&&je("WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return _||l},this.setReferenceSpace=function(z){_=z},this.getBaseLayer=function(){return m!==null?m:x},this.getBinding=function(){return P===null&&W&&(P=new XRWebGLBinding(o,n)),P},this.getFrame=function(){return N},this.getSession=function(){return o},this.setSession=async function(z){if(o=z,o!==null){if(Y=t.getRenderTarget(),o.addEventListener("select",$),o.addEventListener("selectstart",$),o.addEventListener("selectend",$),o.addEventListener("squeeze",$),o.addEventListener("squeezestart",$),o.addEventListener("squeezeend",$),o.addEventListener("end",Z),o.addEventListener("inputsourceschange",ae),U.xrCompatible!==!0&&await n.makeXRCompatible(),f=t.getPixelRatio(),t.getSize(O),W&&"createProjectionLayer"in XRWebGLBinding.prototype){let Re=null,Ne=null,Te=null;U.depth&&(Te=U.stencil?n.DEPTH24_STENCIL8:n.DEPTH_COMPONENT24,Re=U.stencil?cn:mn,Ne=U.stencil?Pn:en);const Ve={colorFormat:n.RGBA8,depthFormat:Te,scaleFactor:r};P=this.getBinding(),m=P.createProjectionLayer(Ve),o.updateRenderState({layers:[m]}),t.setPixelRatio(1),t.setSize(m.textureWidth,m.textureHeight,!1),g=new Nt(m.textureWidth,m.textureHeight,{format:zt,type:Ht,depthTexture:new Vn(m.textureWidth,m.textureHeight,Ne,void 0,void 0,void 0,void 0,void 0,void 0,Re),stencilBuffer:U.stencil,colorSpace:t.outputColorSpace,samples:U.antialias?4:0,resolveDepthBuffer:m.ignoreDepthValues===!1,resolveStencilBuffer:m.ignoreDepthValues===!1,storeMultisampledDepthBuffer:m.ignoreDepthValues===!1,storeMultisampledStencilBuffer:m.ignoreDepthValues===!1})}else{const Re={antialias:U.antialias,alpha:!0,depth:U.depth,stencil:U.stencil,framebufferScaleFactor:r};x=new XRWebGLLayer(o,n,Re),o.updateRenderState({baseLayer:x}),t.setPixelRatio(1),t.setSize(x.framebufferWidth,x.framebufferHeight,!1),g=new Nt(x.framebufferWidth,x.framebufferHeight,{format:zt,type:Ht,colorSpace:t.outputColorSpace,stencilBuffer:U.stencil,resolveDepthBuffer:x.ignoreDepthValues===!1,resolveStencilBuffer:x.ignoreDepthValues===!1,storeMultisampledDepthBuffer:x.ignoreDepthValues===!1,storeMultisampledStencilBuffer:x.ignoreDepthValues===!1})}g.isXRRenderTarget=!0,this.setFoveation(T),_=null,l=await o.requestReferenceSpace(u),Ke.setContext(o),Ke.start(),i.isPresenting=!0,i.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(o!==null)return o.environmentBlendMode},this.getDepthTexture=function(){return h.getDepthTexture()};function ae(z){for(let J=0;J<z.removed.length;J++){const Re=z.removed[J],Ne=S.indexOf(Re);Ne>=0&&(S[Ne]=null,b[Ne].disconnect(Re))}for(let J=0;J<z.added.length;J++){const Re=z.added[J];let Ne=S.indexOf(Re);if(Ne===-1){for(let Ve=0;Ve<b.length;Ve++)if(Ve>=S.length){S.push(Re),Ne=Ve;break}else if(S[Ve]===null){S[Ve]=Re,Ne=Ve;break}if(Ne===-1)break}const Te=b[Ne];Te&&Te.connect(Re)}}const Q=new ye,te=new ye;function ne(z,J,Re){Q.setFromMatrixPosition(J.matrixWorld),te.setFromMatrixPosition(Re.matrixWorld);const Ne=Q.distanceTo(te),Te=J.projectionMatrix.elements,Ve=Re.projectionMatrix.elements,ht=Te[14]/(Te[10]-1),Be=Te[14]/(Te[10]+1),ke=(Te[9]+1)/Te[5],Je=(Te[9]-1)/Te[5],He=(Te[8]-1)/Te[0],it=(Ve[8]+1)/Ve[0],mt=ht*He,Tt=ht*it,st=Ne/(-He+it),ut=st*-He;if(J.matrixWorld.decompose(z.position,z.quaternion,z.scale),z.translateX(ut),z.translateZ(st),z.matrixWorld.compose(z.position,z.quaternion,z.scale),z.matrixWorldInverse.copy(z.matrixWorld).invert(),Te[10]===-1)z.projectionMatrix.copy(J.projectionMatrix),z.projectionMatrixInverse.copy(J.projectionMatrixInverse);else{const R=ht+st,Et=Be+st,Xe=mt-ut,p=Tt+(Ne-ut),a=ke*Be/Et*R,C=Je*Be/Et*R;z.projectionMatrix.makePerspective(Xe,p,a,C,R,Et),z.projectionMatrixInverse.copy(z.projectionMatrix).invert()}}function Ue(z,J){J===null?z.matrixWorld.copy(z.matrix):z.matrixWorld.multiplyMatrices(J.matrixWorld,z.matrix),z.matrixWorldInverse.copy(z.matrixWorld).invert()}this.updateCamera=function(z){if(o===null)return;let J=z.near,Re=z.far;h.texture!==null&&(h.depthNear>0&&(J=h.depthNear),h.depthFar>0&&(Re=h.depthFar)),j.near=H.near=F.near=J,j.far=H.far=F.far=Re,(w!==j.near||q!==j.far)&&(o.updateRenderState({depthNear:j.near,depthFar:j.far}),w=j.near,q=j.far),j.layers.mask=z.layers.mask|6,F.layers.mask=j.layers.mask&-5,H.layers.mask=j.layers.mask&-3;const Ne=z.parent,Te=j.cameras;Ue(j,Ne);for(let Ve=0;Ve<Te.length;Ve++)Ue(Te[Ve],Ne);Te.length===2?ne(j,F,H):j.projectionMatrix.copy(F.projectionMatrix),E===null&&z.isPerspectiveCamera&&(E={camera:z,fov:z.fov,zoom:z.zoom}),De(z,j,Ne)};function De(z,J,Re){Re===null?z.matrix.copy(J.matrixWorld):(z.matrix.copy(Re.matrixWorld),z.matrix.invert(),z.matrix.multiply(J.matrixWorld)),z.matrix.decompose(z.position,z.quaternion,z.scale),z.updateMatrixWorld(!0),z.projectionMatrix.copy(J.projectionMatrix),z.projectionMatrixInverse.copy(J.projectionMatrixInverse),z.isPerspectiveCamera&&(z.fov=Xo*2*Math.atan(1/z.projectionMatrix.elements[5]),z.zoom=1)}this.getCamera=function(){return j},this.getFoveation=function(){if(!(m===null&&x===null))return T},this.setFoveation=function(z){T=z,m!==null&&(m.fixedFoveation=z),x!==null&&x.fixedFoveation!==void 0&&(x.fixedFoveation=z)},this.hasDepthSensing=function(){return h.texture!==null},this.getDepthSensingMesh=function(){return h.getMesh(j)},this.getCameraTexture=function(z){return c[z]};let ft=null;function Ye(z,J){if(I=J.getViewerPose(_||l),N=J,I!==null){const Re=I.views;x!==null&&(t.setRenderTargetFramebuffer(g,x.framebuffer),t.setRenderTarget(g));let Ne=!1;Re.length!==j.cameras.length&&(j.cameras.length=0,Ne=!0);for(let Be=0;Be<Re.length;Be++){const ke=Re[Be];let Je=null;if(x!==null)Je=x.getViewport(ke);else{const it=P.getViewSubImage(m,ke);Je=it.viewport,Be===0&&(t.setRenderTargetTextures(g,it.colorTexture,it.depthStencilTexture),t.setRenderTarget(g))}let He=k[Be];He===void 0&&(He=new Fn,He.layers.enable(Be),He.viewport=new wt,k[Be]=He),He.matrix.fromArray(ke.transform.matrix),He.matrix.decompose(He.position,He.quaternion,He.scale),He.projectionMatrix.fromArray(ke.projectionMatrix),He.projectionMatrixInverse.copy(He.projectionMatrix).invert(),He.viewport.set(Je.x,Je.y,Je.width,Je.height),Be===0&&(j.matrix.copy(He.matrix),j.matrix.decompose(j.position,j.quaternion,j.scale)),Ne===!0&&j.cameras.push(He)}const Te=o.enabledFeatures;if(Te&&Te.includes("depth-sensing")&&o.depthUsage=="gpu-optimized"&&W){P=i.getBinding();const Be=P.getDepthInformation(Re[0]);Be&&Be.isValid&&Be.texture&&h.init(Be,o.renderState)}if(Te&&Te.includes("camera-access")&&W){t.state.unbindTexture(),P=i.getBinding();for(let Be=0;Be<Re.length;Be++){const ke=Re[Be].camera;if(ke){let Je=c[ke];Je||(Je=new gr,c[ke]=Je);const He=P.getCameraImage(ke);Je.sourceTexture=He}}}}for(let Re=0;Re<b.length;Re++){const Ne=S[Re],Te=b[Re];Ne!==null&&Te!==void 0&&Te.update(Ne,J,_||l)}ft&&ft(z,J),J.detectedPlanes&&i.dispatchEvent({type:"planesdetected",data:J}),N=null}const Ke=new yr;Ke.setAnimationLoop(Ye),this.setAnimationLoop=function(z){ft=z},this.dispose=function(){}}}const Ou=new hn,Gr=new ze;Gr.set(-1,0,0,0,1,0,0,0,1);function Fu(e,t){function n(h,c){h.matrixAutoUpdate===!0&&h.updateMatrix(),c.value.copy(h.matrix)}function i(h,c){c.color.getRGB(h.fogColor.value,mr(e)),c.isFog?(h.fogNear.value=c.near,h.fogFar.value=c.far):c.isFogExp2&&(h.fogDensity.value=c.density)}function o(h,c,U,Y,g){c.isNodeMaterial?c.uniformsNeedUpdate=!1:c.isMeshBasicMaterial?r(h,c):c.isMeshLambertMaterial?(r(h,c),c.envMap&&(h.envMapIntensity.value=c.envMapIntensity)):c.isMeshToonMaterial?(r(h,c),P(h,c)):c.isMeshPhongMaterial?(r(h,c),I(h,c),c.envMap&&(h.envMapIntensity.value=c.envMapIntensity)):c.isMeshStandardMaterial?(r(h,c),m(h,c),c.isMeshPhysicalMaterial&&x(h,c,g)):c.isMeshMatcapMaterial?(r(h,c),N(h,c)):c.isMeshDepthMaterial?r(h,c):c.isMeshDistanceMaterial?(r(h,c),W(h,c)):c.isMeshNormalMaterial?r(h,c):c.isLineBasicMaterial?(l(h,c),c.isLineDashedMaterial&&u(h,c)):c.isPointsMaterial?T(h,c,U,Y):c.isSpriteMaterial?_(h,c):c.isShadowMaterial?(h.color.value.copy(c.color),h.opacity.value=c.opacity):c.isShaderMaterial&&(c.uniformsNeedUpdate=!1)}function r(h,c){h.opacity.value=c.opacity,c.color&&h.diffuse.value.copy(c.color),c.emissive&&h.emissive.value.copy(c.emissive).multiplyScalar(c.emissiveIntensity),c.map&&(h.map.value=c.map,n(c.map,h.mapTransform)),c.alphaMap&&(h.alphaMap.value=c.alphaMap,n(c.alphaMap,h.alphaMapTransform)),c.bumpMap&&(h.bumpMap.value=c.bumpMap,n(c.bumpMap,h.bumpMapTransform),h.bumpScale.value=c.bumpScale,c.side===Dt&&(h.bumpScale.value*=-1)),c.normalMap&&(h.normalMap.value=c.normalMap,n(c.normalMap,h.normalMapTransform),h.normalScale.value.copy(c.normalScale),c.side===Dt&&h.normalScale.value.negate()),c.displacementMap&&(h.displacementMap.value=c.displacementMap,n(c.displacementMap,h.displacementMapTransform),h.displacementScale.value=c.displacementScale,h.displacementBias.value=c.displacementBias),c.emissiveMap&&(h.emissiveMap.value=c.emissiveMap,n(c.emissiveMap,h.emissiveMapTransform)),c.specularMap&&(h.specularMap.value=c.specularMap,n(c.specularMap,h.specularMapTransform)),c.alphaTest>0&&(h.alphaTest.value=c.alphaTest);const U=t.get(c),Y=U.envMap,g=U.envMapRotation;Y&&(h.envMap.value=Y,h.envMapRotation.value.setFromMatrix4(Ou.makeRotationFromEuler(g)).transpose(),Y.isCubeTexture&&Y.isRenderTargetTexture===!1&&h.envMapRotation.value.premultiply(Gr),h.reflectivity.value=c.reflectivity,h.ior.value=c.ior,h.refractionRatio.value=c.refractionRatio),c.lightMap&&(h.lightMap.value=c.lightMap,h.lightMapIntensity.value=c.lightMapIntensity,n(c.lightMap,h.lightMapTransform)),c.aoMap&&(h.aoMap.value=c.aoMap,h.aoMapIntensity.value=c.aoMapIntensity,n(c.aoMap,h.aoMapTransform))}function l(h,c){h.diffuse.value.copy(c.color),h.opacity.value=c.opacity,c.map&&(h.map.value=c.map,n(c.map,h.mapTransform))}function u(h,c){h.dashSize.value=c.dashSize,h.totalSize.value=c.dashSize+c.gapSize,h.scale.value=c.scale}function T(h,c,U,Y){h.diffuse.value.copy(c.color),h.opacity.value=c.opacity,h.size.value=c.size*U,h.scale.value=Y*.5,c.map&&(h.map.value=c.map,n(c.map,h.uvTransform)),c.alphaMap&&(h.alphaMap.value=c.alphaMap,n(c.alphaMap,h.alphaMapTransform)),c.alphaTest>0&&(h.alphaTest.value=c.alphaTest)}function _(h,c){h.diffuse.value.copy(c.color),h.opacity.value=c.opacity,h.rotation.value=c.rotation,c.map&&(h.map.value=c.map,n(c.map,h.mapTransform)),c.alphaMap&&(h.alphaMap.value=c.alphaMap,n(c.alphaMap,h.alphaMapTransform)),c.alphaTest>0&&(h.alphaTest.value=c.alphaTest)}function I(h,c){h.specular.value.copy(c.specular),h.shininess.value=Math.max(c.shininess,1e-4)}function P(h,c){c.gradientMap&&(h.gradientMap.value=c.gradientMap)}function m(h,c){h.metalness.value=c.metalness,c.metalnessMap&&(h.metalnessMap.value=c.metalnessMap,n(c.metalnessMap,h.metalnessMapTransform)),h.roughness.value=c.roughness,c.roughnessMap&&(h.roughnessMap.value=c.roughnessMap,n(c.roughnessMap,h.roughnessMapTransform)),c.envMap&&(h.envMapIntensity.value=c.envMapIntensity)}function x(h,c,U){h.ior.value=c.ior,c.sheen>0&&(h.sheenColor.value.copy(c.sheenColor).multiplyScalar(c.sheen),h.sheenRoughness.value=c.sheenRoughness,c.sheenColorMap&&(h.sheenColorMap.value=c.sheenColorMap,n(c.sheenColorMap,h.sheenColorMapTransform)),c.sheenRoughnessMap&&(h.sheenRoughnessMap.value=c.sheenRoughnessMap,n(c.sheenRoughnessMap,h.sheenRoughnessMapTransform))),c.clearcoat>0&&(h.clearcoat.value=c.clearcoat,h.clearcoatRoughness.value=c.clearcoatRoughness,c.clearcoatMap&&(h.clearcoatMap.value=c.clearcoatMap,n(c.clearcoatMap,h.clearcoatMapTransform)),c.clearcoatRoughnessMap&&(h.clearcoatRoughnessMap.value=c.clearcoatRoughnessMap,n(c.clearcoatRoughnessMap,h.clearcoatRoughnessMapTransform)),c.clearcoatNormalMap&&(h.clearcoatNormalMap.value=c.clearcoatNormalMap,n(c.clearcoatNormalMap,h.clearcoatNormalMapTransform),h.clearcoatNormalScale.value.copy(c.clearcoatNormalScale),c.side===Dt&&h.clearcoatNormalScale.value.negate())),c.dispersion>0&&(h.dispersion.value=c.dispersion),c.retroreflectivity>0&&(h.retroreflectivity.value=c.retroreflectivity),c.iridescence>0&&(h.iridescence.value=c.iridescence,h.iridescenceIOR.value=c.iridescenceIOR,h.iridescenceThicknessMinimum.value=c.iridescenceThicknessRange[0],h.iridescenceThicknessMaximum.value=c.iridescenceThicknessRange[1],c.iridescenceMap&&(h.iridescenceMap.value=c.iridescenceMap,n(c.iridescenceMap,h.iridescenceMapTransform)),c.iridescenceThicknessMap&&(h.iridescenceThicknessMap.value=c.iridescenceThicknessMap,n(c.iridescenceThicknessMap,h.iridescenceThicknessMapTransform))),c.transmission>0&&(h.transmission.value=c.transmission,h.transmissionSamplerMap.value=U.texture,h.transmissionSamplerSize.value.set(U.width,U.height),c.transmissionMap&&(h.transmissionMap.value=c.transmissionMap,n(c.transmissionMap,h.transmissionMapTransform)),h.thickness.value=c.thickness,c.thicknessMap&&(h.thicknessMap.value=c.thicknessMap,n(c.thicknessMap,h.thicknessMapTransform)),h.attenuationDistance.value=c.attenuationDistance,h.attenuationColor.value.copy(c.attenuationColor)),c.anisotropy>0&&(h.anisotropyVector.value.set(c.anisotropy*Math.cos(c.anisotropyRotation),c.anisotropy*Math.sin(c.anisotropyRotation)),c.anisotropyMap&&(h.anisotropyMap.value=c.anisotropyMap,n(c.anisotropyMap,h.anisotropyMapTransform))),h.specularIntensity.value=c.specularIntensity,h.specularColor.value.copy(c.specularColor),c.specularColorMap&&(h.specularColorMap.value=c.specularColorMap,n(c.specularColorMap,h.specularColorMapTransform)),c.specularIntensityMap&&(h.specularIntensityMap.value=c.specularIntensityMap,n(c.specularIntensityMap,h.specularIntensityMapTransform))}function N(h,c){c.matcap&&(h.matcap.value=c.matcap)}function W(h,c){const U=t.get(c).light;h.referencePosition.value.setFromMatrixPosition(U.matrixWorld),h.nearDistance.value=U.shadow.camera.near,h.farDistance.value=U.shadow.camera.far}return{refreshFogUniforms:i,refreshMaterialUniforms:o}}function Bu(e,t,n,i){let o={},r={},l=[];const u=e.getParameter(e.MAX_UNIFORM_BUFFER_BINDINGS);function T(g,b){const S=b.program;i.uniformBlockBinding(g,S)}function _(g,b){let S=o[g.id];S===void 0&&(h(g),S=I(g),o[g.id]=S,g.addEventListener("dispose",U));const O=b.program;i.updateUBOMapping(g,O);const f=t.render.frame;r[g.id]!==f&&(m(g),r[g.id]=f)}function I(g){const b=P();g.__bindingPointIndex=b;const S=e.createBuffer(),O=g.__size,f=g.usage;return e.bindBuffer(e.UNIFORM_BUFFER,S),e.bufferData(e.UNIFORM_BUFFER,O,f),e.bindBuffer(e.UNIFORM_BUFFER,null),e.bindBufferBase(e.UNIFORM_BUFFER,b,S),S}function P(){for(let g=0;g<u;g++)if(l.indexOf(g)===-1)return l.push(g),g;return ct("WebGLRenderer: Maximum number of simultaneously usable uniforms groups reached."),0}function m(g){const b=o[g.id],S=g.uniforms,O=g.__cache;e.bindBuffer(e.UNIFORM_BUFFER,b);for(let f=0,E=S.length;f<E;f++){const F=S[f];if(Array.isArray(F))for(let H=0,k=F.length;H<k;H++)x(F[H],f,H,O);else x(F,f,0,O)}e.bindBuffer(e.UNIFORM_BUFFER,null)}function x(g,b,S,O){if(W(g,b,S,O)===!0){const f=g.__offset,E=g.value;if(Array.isArray(E)){let F=0;for(let H=0;H<E.length;H++){const k=E[H],j=c(k);N(k,g.__data,F),typeof k!="number"&&typeof k!="boolean"&&!k.isMatrix3&&!ArrayBuffer.isView(k)&&(F+=j.storage/Float32Array.BYTES_PER_ELEMENT)}}else N(E,g.__data,0);e.bufferSubData(e.UNIFORM_BUFFER,f,g.__data)}}function N(g,b,S){typeof g=="number"||typeof g=="boolean"?b[0]=g:g.isMatrix3?(b[0]=g.elements[0],b[1]=g.elements[1],b[2]=g.elements[2],b[3]=0,b[4]=g.elements[3],b[5]=g.elements[4],b[6]=g.elements[5],b[7]=0,b[8]=g.elements[6],b[9]=g.elements[7],b[10]=g.elements[8],b[11]=0):ArrayBuffer.isView(g)?b.set(new g.constructor(g.buffer,g.byteOffset,b.length)):g.toArray(b,S)}function W(g,b,S,O){const f=g.value,E=b+"_"+S;if(O[E]===void 0)return typeof f=="number"||typeof f=="boolean"?O[E]=f:ArrayBuffer.isView(f)?O[E]=f.slice():O[E]=f.clone(),!0;{const F=O[E];if(typeof f=="number"||typeof f=="boolean"){if(F!==f)return O[E]=f,!0}else{if(ArrayBuffer.isView(f))return!0;if(F.equals(f)===!1)return F.copy(f),!0}}return!1}function h(g){const b=g.uniforms;let S=0;const O=16;for(let E=0,F=b.length;E<F;E++){const H=Array.isArray(b[E])?b[E]:[b[E]];for(let k=0,j=H.length;k<j;k++){const w=H[k],q=Array.isArray(w.value)?w.value:[w.value];for(let $=0,Z=q.length;$<Z;$++){const ae=q[$],Q=c(ae),te=S%O,ne=te%Q.boundary,Ue=te+ne;S+=ne,Ue!==0&&O-Ue<Q.storage&&(S+=O-Ue),w.__data=new Float32Array(Q.storage/Float32Array.BYTES_PER_ELEMENT),w.__offset=S,S+=Q.storage}}}const f=S%O;return f>0&&(S+=O-f),g.__size=S,g.__cache={},this}function c(g){const b={boundary:0,storage:0};return typeof g=="number"||typeof g=="boolean"?(b.boundary=4,b.storage=4):g.isVector2?(b.boundary=8,b.storage=8):g.isVector3||g.isColor?(b.boundary=16,b.storage=12):g.isVector4?(b.boundary=16,b.storage=16):g.isMatrix3?(b.boundary=48,b.storage=48):g.isMatrix4?(b.boundary=64,b.storage=64):g.isTexture?je("WebGLRenderer: Texture samplers can not be part of an uniforms group."):ArrayBuffer.isView(g)?(b.boundary=16,b.storage=g.byteLength):je("WebGLRenderer: Unsupported uniform value type.",g),b}function U(g){const b=g.target;b.removeEventListener("dispose",U);const S=l.indexOf(b.__bindingPointIndex);l.splice(S,1),e.deleteBuffer(o[b.id]),delete o[b.id],delete r[b.id]}function Y(){for(const g in o)e.deleteBuffer(o[g]);l=[],o={},r={}}return{bind:T,update:_,dispose:Y}}const Hu=new Uint16Array([12469,15057,12620,14925,13266,14620,13807,14376,14323,13990,14545,13625,14713,13328,14840,12882,14931,12528,14996,12233,15039,11829,15066,11525,15080,11295,15085,10976,15082,10705,15073,10495,13880,14564,13898,14542,13977,14430,14158,14124,14393,13732,14556,13410,14702,12996,14814,12596,14891,12291,14937,11834,14957,11489,14958,11194,14943,10803,14921,10506,14893,10278,14858,9960,14484,14039,14487,14025,14499,13941,14524,13740,14574,13468,14654,13106,14743,12678,14818,12344,14867,11893,14889,11509,14893,11180,14881,10751,14852,10428,14812,10128,14765,9754,14712,9466,14764,13480,14764,13475,14766,13440,14766,13347,14769,13070,14786,12713,14816,12387,14844,11957,14860,11549,14868,11215,14855,10751,14825,10403,14782,10044,14729,9651,14666,9352,14599,9029,14967,12835,14966,12831,14963,12804,14954,12723,14936,12564,14917,12347,14900,11958,14886,11569,14878,11247,14859,10765,14828,10401,14784,10011,14727,9600,14660,9289,14586,8893,14508,8533,15111,12234,15110,12234,15104,12216,15092,12156,15067,12010,15028,11776,14981,11500,14942,11205,14902,10752,14861,10393,14812,9991,14752,9570,14682,9252,14603,8808,14519,8445,14431,8145,15209,11449,15208,11451,15202,11451,15190,11438,15163,11384,15117,11274,15055,10979,14994,10648,14932,10343,14871,9936,14803,9532,14729,9218,14645,8742,14556,8381,14461,8020,14365,7603,15273,10603,15272,10607,15267,10619,15256,10631,15231,10614,15182,10535,15118,10389,15042,10167,14963,9787,14883,9447,14800,9115,14710,8665,14615,8318,14514,7911,14411,7507,14279,7198,15314,9675,15313,9683,15309,9712,15298,9759,15277,9797,15229,9773,15166,9668,15084,9487,14995,9274,14898,8910,14800,8539,14697,8234,14590,7790,14479,7409,14367,7067,14178,6621,15337,8619,15337,8631,15333,8677,15325,8769,15305,8871,15264,8940,15202,8909,15119,8775,15022,8565,14916,8328,14804,8009,14688,7614,14569,7287,14448,6888,14321,6483,14088,6171,15350,7402,15350,7419,15347,7480,15340,7613,15322,7804,15287,7973,15229,8057,15148,8012,15046,7846,14933,7611,14810,7357,14682,7069,14552,6656,14421,6316,14251,5948,14007,5528,15356,5942,15356,5977,15353,6119,15348,6294,15332,6551,15302,6824,15249,7044,15171,7122,15070,7050,14949,6861,14818,6611,14679,6349,14538,6067,14398,5651,14189,5311,13935,4958,15359,4123,15359,4153,15356,4296,15353,4646,15338,5160,15311,5508,15263,5829,15188,6042,15088,6094,14966,6001,14826,5796,14678,5543,14527,5287,14377,4985,14133,4586,13869,4257,15360,1563,15360,1642,15358,2076,15354,2636,15341,3350,15317,4019,15273,4429,15203,4732,15105,4911,14981,4932,14836,4818,14679,4621,14517,4386,14359,4156,14083,3795,13808,3437,15360,122,15360,137,15358,285,15355,636,15344,1274,15322,2177,15281,2765,15215,3223,15120,3451,14995,3569,14846,3567,14681,3466,14511,3305,14344,3121,14037,2800,13753,2467,15360,0,15360,1,15359,21,15355,89,15346,253,15325,479,15287,796,15225,1148,15133,1492,15008,1749,14856,1882,14685,1886,14506,1783,14324,1608,13996,1398,13702,1183]);let Bt=null;function Gu(){return Bt===null&&(Bt=new Yo(Hu,16,16,pn,Xt),Bt.name="DFG_LUT",Bt.minFilter=Lt,Bt.magFilter=Lt,Bt.wrapS=ui,Bt.wrapT=ui,Bt.generateMipmaps=!1,Bt.needsUpdate=!0),Bt}class Qp{constructor(t={}){const{canvas:n=so(),context:i=null,depth:o=!0,stencil:r=!1,alpha:l=!1,antialias:u=!1,premultipliedAlpha:T=!0,preserveDrawingBuffer:_=!1,powerPreference:I="default",failIfMajorPerformanceCaveat:P=!1,reversedDepthBuffer:m=!1,outputBufferType:x=Ht}=t;this.isWebGLRenderer=!0;let N;if(i!==null){if(typeof WebGLRenderingContext<"u"&&i instanceof WebGLRenderingContext)throw new Error("THREE.WebGLRenderer: WebGL 1 is not supported since r163.");N=i.getContextAttributes().alpha}else N=l;const W=x,h=new Set([cr,fr,dr]),c=new Set([Ht,en,kn,Pn,ur,hr]),U=new Uint32Array(4),Y=new Int32Array(4),g=new ye;let b=null,S=null;const O=[],f=[];let E=null;this.domElement=n,this.debug={checkShaderErrors:!0,diagnostics:{keywords:!1},onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this.toneMapping=Gt,this.toneMappingExposure=1,this.transmissionResolutionScale=1;const F=this;let H=!1,k=null,j=null,w=null,q=null;this._outputColorSpace=lo;let $=0,Z=0,ae=null,Q=-1,te=null;const ne=new wt,Ue=new wt;let De=null;const ft=new nt(0);let Ye=0,Ke=n.width,z=n.height,J=1,Re=null,Ne=null;const Te=new wt(0,0,Ke,z),Ve=new wt(0,0,Ke,z);let ht=!1;const Be=new or;let ke=!1,Je=!1;const He=new hn,it=new ye,mt=new wt,Tt={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0};let st=!1;function ut(){return ae===null?J:1}let R=i;function Et(s,M){return n.getContext(s,M)}let Xe,p,a,C,y,G,ie,se,V,K,le,Ce,ge,ce,Pe,Le,Ie,A,fe,X,de,Se,ee;try{const s={alpha:!0,depth:o,stencil:r,antialias:u,premultipliedAlpha:T,preserveDrawingBuffer:_,powerPreference:I,failIfMajorPerformanceCaveat:P};if("setAttribute"in n&&n.setAttribute("data-engine",`three.js r${co}`),n.addEventListener("webglcontextlost",at,!1),n.addEventListener("webglcontextrestored",qe,!1),n.addEventListener("webglcontextcreationerror",It,!1),R===null){const M="webgl2";if(R=Et(M,s),R===null)throw Et(M)?new Error("THREE.WebGLRenderer: Error creating WebGL context with your selected attributes."):new Error("THREE.WebGLRenderer: Error creating WebGL context.")}d()}catch(s){throw n.removeEventListener("webglcontextlost",at,!1),n.removeEventListener("webglcontextrestored",qe,!1),n.removeEventListener("webglcontextcreationerror",It,!1),ct("WebGLRenderer: "+s.message),s}function d(){Xe=new Gf(R),Xe.init(),de=new Du(R,Xe),p=new Lf(R,Xe,t,de),a=new wu(R,Xe),p.reversedDepthBuffer&&m&&a.buffers.depth.setReversed(!0),j=R.createFramebuffer(),w=R.createFramebuffer(),q=R.createFramebuffer(),C=new zf(R),y=new mu,G=new Lu(R,Xe,a,y,p,de,C),ie=new Hf(F),se=new Ws(R),Se=new Pf(R,se),V=new Vf(R,se,C,Se),K=new Xf(R,V,se,Se,C),A=new Wf(R,p,G),Pe=new Df(y),le=new pu(F,ie,Xe,p,Se,Pe),Ce=new Fu(F,y),ge=new gu,ce=new Tu(Xe),Ie=new Cf(F,ie,a,K,N,T),Le=new Pu(F,K,p),ee=new Bu(R,C,p,a),fe=new wf(R,Xe,C),X=new kf(R,Xe,C),C.programs=le.programs,F.capabilities=p,F.extensions=Xe,F.properties=y,F.renderLists=ge,F.shadowMap=Le,F.state=a,F.info=C}W!==Ht&&(E=new Kf(W,n.width,n.height,u,o,r));const v=new Nu(F,R);this.xr=v,this.getContext=function(){return R},this.getContextAttributes=function(){return R.getContextAttributes()},this.forceContextLoss=function(){const s=Xe.get("WEBGL_lose_context");s&&s.loseContext()},this.forceContextRestore=function(){const s=Xe.get("WEBGL_lose_context");s&&s.restoreContext()},this.getPixelRatio=function(){return J},this.setPixelRatio=function(s){s!==void 0&&(J=s,this.setSize(Ke,z,!1))},this.getSize=function(s){return s.set(Ke,z)},this.setSize=function(s,M,B=!0){if(v.isPresenting){je("WebGLRenderer: Can't change size while VR device is presenting.");return}Ke=s,z=M,n.width=Math.floor(s*J),n.height=Math.floor(M*J),B===!0&&(n.style.width=s+"px",n.style.height=M+"px"),E!==null&&E.setSize(n.width,n.height),this.setViewport(0,0,s,M)},this.getDrawingBufferSize=function(s){return s.set(Ke*J,z*J).floor()},this.setDrawingBufferSize=function(s,M,B){Ke=s,z=M,J=B,n.width=Math.floor(s*B),n.height=Math.floor(M*B),this.setViewport(0,0,s,M)},this.setEffects=function(s){if(W===Ht){ct("WebGLRenderer: setEffects() requires outputBufferType set to HalfFloatType or FloatType.");return}if(s){for(let M=0;M<s.length;M++)if(s[M].isOutputPass===!0){je("WebGLRenderer: OutputPass is not needed in setEffects(). Tone mapping and color space conversion are applied automatically.");break}}E.setEffects(s||[])},this.getCurrentViewport=function(s){return s.copy(ne)},this.getViewport=function(s){return s.copy(Te)},this.setViewport=function(s,M,B,L){s.isVector4?Te.set(s.x,s.y,s.z,s.w):Te.set(s,M,B,L),a.viewport(ne.copy(Te).multiplyScalar(J).round())},this.getScissor=function(s){return s.copy(Ve)},this.setScissor=function(s,M,B,L){s.isVector4?Ve.set(s.x,s.y,s.z,s.w):Ve.set(s,M,B,L),a.scissor(Ue.copy(Ve).multiplyScalar(J).round())},this.getScissorTest=function(){return ht},this.setScissorTest=function(s){a.setScissorTest(ht=s)},this.setOpaqueSort=function(s){Re=s},this.setTransparentSort=function(s){Ne=s},this.getClearColor=function(s){return s.copy(Ie.getClearColor())},this.setClearColor=function(){Ie.setClearColor(...arguments)},this.getClearAlpha=function(){return Ie.getClearAlpha()},this.setClearAlpha=function(){Ie.setClearAlpha(...arguments)},this.clear=function(s=!0,M=!0,B=!0){let L=0;if(s){let D=!1;if(ae!==null){const Ee=ae.texture.format;D=h.has(Ee)}if(D){const Ee=ae.texture.type,xe=c.has(Ee),ve=Ie.getClearColor(),be=Ie.getClearAlpha(),we=ve.r,Oe=ve.g,Ge=ve.b;xe?(U[0]=we,U[1]=Oe,U[2]=Ge,U[3]=be,R.clearBufferuiv(R.COLOR,0,U)):(Y[0]=we,Y[1]=Oe,Y[2]=Ge,Y[3]=be,R.clearBufferiv(R.COLOR,0,Y))}else L|=R.COLOR_BUFFER_BIT}M&&(L|=R.DEPTH_BUFFER_BIT,this.state.buffers.depth.setMask(!0)),B&&(L|=R.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),L!==0&&R.clear(L)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.setNodesHandler=function(s){s.setRenderer(this),k=s},this.dispose=function(){n.removeEventListener("webglcontextlost",at,!1),n.removeEventListener("webglcontextrestored",qe,!1),n.removeEventListener("webglcontextcreationerror",It,!1),Ie.dispose(),ge.dispose(),ce.dispose(),y.dispose(),ie.dispose(),K.dispose(),Se.dispose(),ee.dispose(),le.dispose(),v.dispose(),v.removeEventListener("sessionstart",Di),v.removeEventListener("sessionend",Ui),Qt.stop()};function at(s){s.preventDefault(),Gi("WebGLRenderer: Context Lost."),H=!0}function qe(){Gi("WebGLRenderer: Context Restored."),H=!1;const s=C.autoReset,M=Le.enabled,B=Le.autoUpdate,L=Le.needsUpdate,D=Le.type;d(),C.autoReset=s,Le.enabled=M,Le.autoUpdate=B,Le.needsUpdate=L,Le.type=D}function It(s){ct("WebGLRenderer: A WebGL context could not be created. Reason: ",s.statusMessage)}function Ot(s){const M=s.target;M.removeEventListener("dispose",Ot),eo(M)}function eo(s){to(s),y.remove(s)}function to(s){const M=y.get(s).programs;M!==void 0&&(M.forEach(function(B){le.releaseProgram(B)}),s.isShaderMaterial&&le.releaseShaderCache(s))}this.renderBufferDirect=function(s,M,B,L,D,Ee){M===null&&(M=Tt);const xe=D.isMesh&&D.matrixWorld.determinantAffine()<0,ve=ao(s,M,B,L,D);a.setMaterial(L,xe);let be=B.index,we=1;if(L.wireframe===!0){if(be=V.getWireframeAttribute(B),be===void 0)return;we=2}const Oe=B.drawRange,Ge=B.attributes.position;let Ae=Oe.start*we,Ze=(Oe.start+Oe.count)*we;Ee!==null&&(Ae=Math.max(Ae,Ee.start*we),Ze=Math.min(Ze,(Ee.start+Ee.count)*we)),be!==null?(Ae=Math.max(Ae,0),Ze=Math.min(Ze,be.count)):Ge!=null&&(Ae=Math.max(Ae,0),Ze=Math.min(Ze,Ge.count));const _t=Ze-Ae;if(_t<0||_t===1/0)return;Se.setup(D,L,ve,B,be);let lt,et=fe;if(be!==null&&(lt=se.get(be),et=X,et.setIndex(lt)),D.isMesh)L.wireframe===!0?(a.setLineWidth(L.wireframeLinewidth*ut()),et.setMode(R.LINES)):et.setMode(R.TRIANGLES);else if(D.isLine){let bt=L.linewidth;bt===void 0&&(bt=1),a.setLineWidth(bt*ut()),D.isLineSegments?et.setMode(R.LINES):D.isLineLoop?et.setMode(R.LINE_LOOP):et.setMode(R.LINE_STRIP)}else D.isPoints?et.setMode(R.POINTS):D.isSprite&&et.setMode(R.TRIANGLES);if(D.isBatchedMesh)if(Xe.get("WEBGL_multi_draw"))et.renderMultiDraw(D._multiDrawStarts,D._multiDrawCounts,D._multiDrawCount);else{const bt=D._multiDrawStarts,Me=D._multiDrawCounts,At=D._multiDrawCount,We=be?se.get(be).bytesPerElement:1,Ut=y.get(L).currentProgram.getUniforms();for(let Ft=0;Ft<At;Ft++)Ut.setValue(R,"_gl_DrawID",Ft),et.render(bt[Ft]/We,Me[Ft])}else if(D.isInstancedMesh)et.renderInstances(Ae,_t,D.count);else if(B.isInstancedBufferGeometry){const bt=B._maxInstanceCount!==void 0?B._maxInstanceCount:1/0,Me=Math.min(B.instanceCount,bt);et.renderInstances(Ae,_t,Me)}else et.render(Ae,_t)};function Li(s,M,B,L){k!==null&&s.isNodeMaterial&&k.setObject(L,s),ke===!0&&Pe.setState(s,B,!1),s.transparent===!0&&s.side===kt&&s.forceSinglePass===!1?(s.side=Dt,s.needsUpdate=!0,Dn(s,M,L),s.side=Cn,s.needsUpdate=!0,Dn(s,M,L),s.side=kt):Dn(s,M,L)}this.compile=function(s,M,B=null){B===null&&(B=s),k!==null&&k.renderStart(s,M,B),S=ce.get(B),S.init(M),f.push(S),B.traverseVisible(function(D){D.isLight&&D.layers.test(M.layers)&&(S.pushLight(D),D.castShadow&&S.pushShadow(D))}),s!==B&&s.traverseVisible(function(D){D.isLight&&D.layers.test(M.layers)&&(S.pushLight(D),D.castShadow&&S.pushShadow(D))}),S.setupLights(),k!==null&&k.updateLights(S.state.lightsArray),Je=this.localClippingEnabled,ke=Pe.init(this.clippingPlanes,Je),ke===!0&&Pe.setGlobalState(this.clippingPlanes,M),k!==null&&Le.render(S.state.shadowsArray,B,M);const L=new Set;return s.traverse(function(D){if(!(D.isMesh||D.isPoints||D.isLine||D.isSprite))return;const Ee=D.material;if(Ee)if(Array.isArray(Ee))for(let xe=0;xe<Ee.length;xe++){const ve=Ee[xe];Li(ve,B,M,D),L.add(ve)}else Li(Ee,B,M,D),L.add(Ee)}),S=f.pop(),k!==null&&k.renderEnd(),L},this.compileAsync=function(s,M,B=null){const L=this.compile(s,M,B);return new Promise(D=>{function Ee(){if(L.forEach(function(xe){const be=y.get(xe).currentProgram;(be===void 0||be.isReady())&&L.delete(xe)}),L.size===0){D(s);return}setTimeout(Ee,10)}Xe.get("KHR_parallel_shader_compile")!==null?Ee():setTimeout(Ee,10)})};let qn=null;function no(s){qn&&qn(s)}function Di(){Qt.stop()}function Ui(){Qt.start()}const Qt=new yr;Qt.setAnimationLoop(no),typeof self<"u"&&Qt.setContext(self),this.setAnimationLoop=function(s){qn=s,v.setAnimationLoop(s),s===null?Qt.stop():Qt.start()},v.addEventListener("sessionstart",Di),v.addEventListener("sessionend",Ui),this.render=function(s,M){if(M!==void 0&&M.isCamera!==!0){ct("WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(H===!0)return;k!==null&&k.renderStart(s,M);const B=v.enabled===!0&&v.isPresenting===!0,L=E!==null&&(ae===null||B)&&E.begin(F,ae);if(s.matrixWorldAutoUpdate===!0&&s.updateMatrixWorld(),M.parent===null&&M.matrixWorldAutoUpdate===!0&&M.updateMatrixWorld(),v.enabled===!0&&v.isPresenting===!0&&(E===null||E.isCompositing()===!1)&&(v.cameraAutoUpdate===!0&&v.updateCamera(M),M=v.getCamera()),s.isScene===!0&&s.onBeforeRender(F,s,M,ae),S=ce.get(s,f.length),S.init(M),S.state.textureUnits=G.getTextureUnits(),f.push(S),He.multiplyMatrices(M.projectionMatrix,M.matrixWorldInverse),Be.setFromProjectionMatrix(He,Vi,M.reversedDepth),Je=this.localClippingEnabled,ke=Pe.init(this.clippingPlanes,Je),b=ge.get(s,O.length),b.init(),O.push(b),v.enabled===!0&&v.isPresenting===!0){const xe=F.xr.getDepthSensingMesh();xe!==null&&Zn(xe,M,-1/0,F.sortObjects)}Zn(s,M,0,F.sortObjects),b.finish(),k!==null&&k.updateLights(S.state.lightsArray),F.sortObjects===!0&&b.sort(Re,Ne),st=v.enabled===!1||v.isPresenting===!1||v.hasDepthSensing()===!1,st&&Ie.addToRenderList(b,s),this.info.render.frame++,this.info.autoReset===!0&&this.info.reset(),ke===!0&&Pe.beginShadows();const D=S.state.shadowsArray;if(Le.render(D,s,M),ke===!0&&Pe.endShadows(),(L&&E.hasRenderPass())===!1){const xe=b.opaque,ve=b.transmissive;if(S.setupLights(),M.isArrayCamera){const be=M.cameras;if(ve.length>0)for(let we=0,Oe=be.length;we<Oe;we++){const Ge=be[we];Ii(xe,ve,s,Ge)}st&&Ie.render(s);for(let we=0,Oe=be.length;we<Oe;we++){const Ge=be[we];yi(b,s,Ge,Ge.viewport)}}else ve.length>0&&Ii(xe,ve,s,M),st&&Ie.render(s),yi(b,s,M)}ae!==null&&Z===0&&(G.updateMultisampleRenderTarget(ae),G.updateRenderTargetMipmap(ae)),L&&E.end(F),s.isScene===!0&&s.onAfterRender(F,s,M),Se.resetDefaultState(),Q=-1,te=null,f.pop(),f.length>0?(S=f[f.length-1],G.setTextureUnits(S.state.textureUnits),ke===!0&&Pe.setGlobalState(F.clippingPlanes,S.state.camera)):S=null,O.pop(),O.length>0?b=O[O.length-1]:b=null,k!==null&&k.renderEnd()};function Zn(s,M,B,L){if(s.visible===!1)return;if(s.layers.test(M.layers)){if(s.isGroup)B=s.renderOrder;else if(s.isLOD)s.autoUpdate===!0&&s.update(M);else if(s.isLightProbeGrid)S.pushLightProbeGrid(s);else if(s.isLight)S.pushLight(s),s.castShadow&&S.pushShadow(s);else if(s.isSprite){if(!s.frustumCulled||s.intersectsFrustum(Be)){L&&mt.setFromMatrixPosition(s.matrixWorld).applyMatrix4(He);const xe=K.update(s),ve=s.material;ve.visible&&b.push(s,xe,ve,B,mt.z,null,M)}}else if((s.isMesh||s.isLine||s.isPoints)&&(!s.frustumCulled||s.intersectsFrustum(Be))){const xe=K.update(s),ve=s.material;if(L&&(s.boundingSphere!==void 0?(s.boundingSphere===null&&s.computeBoundingSphere(),mt.copy(s.boundingSphere.center)):(xe.boundingSphere===null&&xe.computeBoundingSphere(),mt.copy(xe.boundingSphere.center)),mt.applyMatrix4(s.matrixWorld).applyMatrix4(He)),Array.isArray(ve)){const be=xe.groups;for(let we=0,Oe=be.length;we<Oe;we++){const Ge=be[we],Ae=ve[Ge.materialIndex];Ae&&Ae.visible&&b.push(s,xe,Ae,B,mt.z,Ge,M)}}else ve.visible&&b.push(s,xe,ve,B,mt.z,null,M)}}const Ee=s.children;for(let xe=0,ve=Ee.length;xe<ve;xe++)Zn(Ee[xe],M,B,L)}function yi(s,M,B,L){const{opaque:D,transmissive:Ee,transparent:xe}=s;S.setupLightsView(B),ke===!0&&Pe.setGlobalState(F.clippingPlanes,B),L&&a.viewport(ne.copy(L)),D.length>0&&Ln(D,M,B),Ee.length>0&&Ln(Ee,M,B),xe.length>0&&Ln(xe,M,B),a.buffers.depth.setTest(!0),a.buffers.depth.setMask(!0),a.buffers.color.setMask(!0),a.setPolygonOffset(!1)}function Ii(s,M,B,L){if((B.isScene===!0?B.overrideMaterial:null)!==null)return;if(S.state.transmissionRenderTarget[L.id]===void 0){const Ae=Xe.has("EXT_color_buffer_half_float")||Xe.has("EXT_color_buffer_float");S.state.transmissionRenderTarget[L.id]=new Nt(1,1,{generateMipmaps:!0,type:Ae?Xt:Ht,minFilter:ln,samples:Math.max(4,p.samples),stencilBuffer:r,resolveDepthBuffer:!1,resolveStencilBuffer:!1,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,colorSpace:dt.workingColorSpace})}const Ee=S.state.transmissionRenderTarget[L.id],xe=L.viewport||ne;Ee.setSize(xe.z*F.transmissionResolutionScale,xe.w*F.transmissionResolutionScale);const ve=F.getRenderTarget(),be=F.getActiveCubeFace(),we=F.getActiveMipmapLevel();F.setRenderTarget(Ee),F.getClearColor(ft),Ye=F.getClearAlpha(),Ye<1&&F.setClearColor(16777215,.5),F.clear(),st&&Ie.render(B);const Oe=F.toneMapping;F.toneMapping=Gt;const Ge=L.viewport;if(L.viewport!==void 0&&(L.viewport=void 0),S.setupLightsView(L),ke===!0&&Pe.setGlobalState(F.clippingPlanes,L),Ln(s,B,L),G.updateMultisampleRenderTarget(Ee),G.updateRenderTargetMipmap(Ee),Xe.has("WEBGL_multisampled_render_to_texture")===!1){let Ae=!1;for(let Ze=0,_t=M.length;Ze<_t;Ze++){const lt=M[Ze],{object:et,geometry:bt,material:Me,group:At}=lt;if(Me.side===kt&&et.layers.test(L.layers)){const We=Me.side;Me.side=Dt,Me.needsUpdate=!0,Ni(et,B,L,bt,Me,At),Me.side=We,Me.needsUpdate=!0,Ae=!0}}Ae===!0&&(G.updateMultisampleRenderTarget(Ee),G.updateRenderTargetMipmap(Ee))}F.setRenderTarget(ve,be,we),F.setClearColor(ft,Ye),Ge!==void 0&&(L.viewport=Ge),F.toneMapping=Oe}function Ln(s,M,B){const L=M.isScene===!0?M.overrideMaterial:null;for(let D=0,Ee=s.length;D<Ee;D++){const xe=s[D],{object:ve,geometry:be,group:we}=xe;let Oe=xe.material;Oe.allowOverride===!0&&L!==null&&(Oe=L),ve.layers.test(B.layers)&&Ni(ve,M,B,be,Oe,we)}}function Ni(s,M,B,L,D,Ee){k!==null&&D.isNodeMaterial&&k.setObject(s,D),s.onBeforeRender(F,M,B,L,D,Ee),s.modelViewMatrix.multiplyMatrices(B.matrixWorldInverse,s.matrixWorld),s.normalMatrix.getNormalMatrix(s.modelViewMatrix),D.onBeforeRender(F,M,B,L,s,Ee),D.transparent===!0&&D.side===kt&&D.forceSinglePass===!1?(D.side=Dt,D.needsUpdate=!0,F.renderBufferDirect(B,M,L,D,s,Ee),D.side=Cn,D.needsUpdate=!0,F.renderBufferDirect(B,M,L,D,s,Ee),D.side=kt):F.renderBufferDirect(B,M,L,D,s,Ee),s.onAfterRender(F,M,B,L,D,Ee)}function Dn(s,M,B){M.isScene!==!0&&(M=Tt);const L=y.get(s),D=S.state.lights,Ee=S.state.shadowsArray,xe=D.state.version,ve=le.getParameters(s,D.state,Ee,M,B,S.state.lightProbeGridArray),be=le.getProgramCacheKey(ve);let we=L.programs;L.environment=s.isMeshStandardMaterial||s.isMeshLambertMaterial||s.isMeshPhongMaterial?M.environment:null,L.fog=M.fog;const Oe=s.isMeshStandardMaterial||s.isMeshLambertMaterial&&!s.envMap||s.isMeshPhongMaterial&&!s.envMap;L.envMap=ie.get(s.envMap||L.environment,Oe),L.envMapRotation=L.environment!==null&&s.envMap===null?M.environmentRotation:s.envMapRotation,we===void 0&&(s.addEventListener("dispose",Ot),we=new Map,L.programs=we);let Ge=we.get(be);if(Ge!==void 0){if(L.currentProgram===Ge&&L.lightsStateVersion===xe)return Fi(s,ve),Ge}else ve.uniforms=le.getUniforms(s),k!==null&&s.isNodeMaterial&&k.build(s,B,ve),s.onBeforeCompile(ve,F),Ge=le.acquireProgram(ve,be),we.set(be,Ge),L.uniforms=ve.uniforms;const Ae=L.uniforms;return(!s.isShaderMaterial&&!s.isRawShaderMaterial||s.clipping===!0)&&(Ae.clippingPlanes=Pe.uniform),Fi(s,ve),L.needsLights=oo(s),L.lightsStateVersion=xe,L.needsLights&&(Ae.ambientLightColor.value=D.state.ambient,Ae.lightProbe.value=D.state.probe,Ae.sunLights.value=D.state.sun,Ae.sunLightShadows.value=D.state.sunShadow,Ae.directionalLights.value=D.state.directional,Ae.directionalLightShadows.value=D.state.directionalShadow,Ae.spotLights.value=D.state.spot,Ae.spotLightShadows.value=D.state.spotShadow,Ae.rectAreaLights.value=D.state.rectArea,Ae.ltc_1.value=D.state.rectAreaLTC1,Ae.ltc_2.value=D.state.rectAreaLTC2,Ae.pointLights.value=D.state.point,Ae.pointLightShadows.value=D.state.pointShadow,Ae.hemisphereLights.value=D.state.hemi,Ae.sunShadowMatrix.value=D.state.sunShadowMatrix,Ae.sunShadowCascade.value=D.state.sunShadowCascade,Ae.directionalShadowMatrix.value=D.state.directionalShadowMatrix,Ae.spotLightMatrix.value=D.state.spotLightMatrix,Ae.spotLightMap.value=D.state.spotLightMap,Ae.pointShadowMatrix.value=D.state.pointShadowMatrix),L.lightProbeGrid=S.state.lightProbeGridArray.length>0,L.currentProgram=Ge,L.uniformsList=null,Ge}function Oi(s){if(s.uniformsList===null){const M=s.currentProgram.getUniforms();s.uniformsList=Hn.seqWithValue(M.seq,s.uniforms)}return s.uniformsList}function Fi(s,M){const B=y.get(s);B.outputColorSpace=M.outputColorSpace,B.batching=M.batching,B.batchingColor=M.batchingColor,B.instancing=M.instancing,B.instancingColor=M.instancingColor,B.instancingMorph=M.instancingMorph,B.skinning=M.skinning,B.morphTargets=M.morphTargets,B.morphNormals=M.morphNormals,B.morphColors=M.morphColors,B.morphTargetsCount=M.morphTargetsCount,B.numClippingPlanes=M.numClippingPlanes,B.numIntersection=M.numClipIntersection,B.vertexAlphas=M.vertexAlphas,B.vertexTangents=M.vertexTangents,B.toneMapping=M.toneMapping}function io(s,M){if(s.length===0)return null;if(s.length===1)return s[0].texture!==null?s[0]:null;g.setFromMatrixPosition(M.matrixWorld);for(let B=0,L=s.length;B<L;B++){const D=s[B];if(D.texture!==null&&D.boundingBox.containsPoint(g))return D}return null}function ao(s,M,B,L,D){M.isScene!==!0&&(M=Tt),G.resetTextureUnits();const Ee=M.fog,xe=L.isMeshStandardMaterial||L.isMeshLambertMaterial||L.isMeshPhongMaterial?M.environment:null,ve=ae===null?F.outputColorSpace:ae.isXRRenderTarget===!0?ae.texture.colorSpace:dt.workingColorSpace,be=L.isMeshStandardMaterial||L.isMeshLambertMaterial&&!L.envMap||L.isMeshPhongMaterial&&!L.envMap,we=ie.get(L.envMap||xe,be),Oe=L.vertexColors===!0&&!!B.attributes.color&&B.attributes.color.itemSize===4,Ge=!!B.attributes.tangent&&(!!L.normalMap||L.anisotropy>0),Ae=!!B.morphAttributes.position,Ze=!!B.morphAttributes.normal,_t=!!B.morphAttributes.color;let lt=Gt;L.toneMapped&&(ae===null||ae.isXRRenderTarget===!0)&&(lt=F.toneMapping);const et=B.morphAttributes.position||B.morphAttributes.normal||B.morphAttributes.color,bt=et!==void 0?et.length:0,Me=y.get(L),At=S.state.lights;if(ke===!0&&(Je===!0||s!==te)){const rt=s===te&&L.id===Q;Pe.setState(L,s,rt)}let We=!1;L.version===Me.__version?(Me.needsLights&&Me.lightsStateVersion!==At.state.version||Me.outputColorSpace!==ve||D.isBatchedMesh&&Me.batching===!1||!D.isBatchedMesh&&Me.batching===!0||D.isBatchedMesh&&Me.batchingColor===!0&&D._colorsTexture===null||D.isBatchedMesh&&Me.batchingColor===!1&&D._colorsTexture!==null||D.isInstancedMesh&&Me.instancing===!1||!D.isInstancedMesh&&Me.instancing===!0||D.isSkinnedMesh&&Me.skinning===!1||!D.isSkinnedMesh&&Me.skinning===!0||D.isInstancedMesh&&Me.instancingColor===!0&&D.instanceColor===null||D.isInstancedMesh&&Me.instancingColor===!1&&D.instanceColor!==null||D.isInstancedMesh&&Me.instancingMorph===!0&&D.morphTexture===null||D.isInstancedMesh&&Me.instancingMorph===!1&&D.morphTexture!==null||Me.envMap!==we||L.fog===!0&&Me.fog!==Ee||Me.numClippingPlanes!==void 0&&(Me.numClippingPlanes!==Pe.numPlanes||Me.numIntersection!==Pe.numIntersection)||Me.vertexAlphas!==Oe||Me.vertexTangents!==Ge||Me.morphTargets!==Ae||Me.morphNormals!==Ze||Me.morphColors!==_t||Me.toneMapping!==lt||Me.morphTargetsCount!==bt||!!Me.lightProbeGrid!=S.state.lightProbeGridArray.length>0)&&(We=!0):(We=!0,Me.__version=L.version);let Ut=Me.currentProgram;We===!0&&(Ut=Dn(L,M,D),k&&L.isNodeMaterial&&k.onUpdateProgram(L,Ut,Me));let Ft=!1,Yt=!1,nn=!1;const $e=Ut.getUniforms(),pt=Me.uniforms;if(a.useProgram(Ut.program)&&(Ft=!0,Yt=!0,nn=!0),L.id!==Q&&(Q=L.id,Yt=!0),Me.needsLights){const rt=io(S.state.lightProbeGridArray,D);Me.lightProbeGrid!==rt&&(Me.lightProbeGrid=rt,Yt=!0)}if(Ft||te!==s){a.buffers.depth.getReversed()&&s.reversedDepth!==!0&&(s._reversedDepth=!0,s.updateProjectionMatrix()),$e.setValue(R,"projectionMatrix",s.projectionMatrix),$e.setValue(R,"viewMatrix",s.matrixWorldInverse);const qt=$e.map.cameraPosition;qt!==void 0&&qt.setValue(R,it.setFromMatrixPosition(s.matrixWorld)),p.logarithmicDepthBuffer&&$e.setValue(R,"logDepthBufFC",2/(Math.log(s.far+1)/Math.LN2)),(L.isMeshPhongMaterial||L.isMeshToonMaterial||L.isMeshLambertMaterial||L.isMeshBasicMaterial||L.isMeshStandardMaterial||L.isShaderMaterial)&&$e.setValue(R,"isOrthographic",s.isOrthographicCamera===!0),te!==s&&(te=s,Yt=!0,nn=!0)}if(Me.needsLights&&(At.state.sunShadowMap.length>0&&$e.setValue(R,"sunShadowMap",At.state.sunShadowMap,G),At.state.directionalShadowMap.length>0&&$e.setValue(R,"directionalShadowMap",At.state.directionalShadowMap,G),At.state.spotShadowMap.length>0&&$e.setValue(R,"spotShadowMap",At.state.spotShadowMap,G),At.state.pointShadowMap.length>0&&$e.setValue(R,"pointShadowMap",At.state.pointShadowMap,G)),D.isSkinnedMesh){$e.setOptional(R,D,"bindMatrix"),$e.setOptional(R,D,"bindMatrixInverse");const rt=D.skeleton;rt&&(rt.boneTexture===null&&rt.computeBoneTexture(),$e.setValue(R,"boneTexture",rt.boneTexture,G))}D.isBatchedMesh&&($e.setOptional(R,D,"batchingTexture"),$e.setValue(R,"batchingTexture",D._matricesTexture,G),$e.setOptional(R,D,"batchingIdTexture"),$e.setValue(R,"batchingIdTexture",D._indirectTexture,G),$e.setOptional(R,D,"batchingColorTexture"),D._colorsTexture!==null&&$e.setValue(R,"batchingColorTexture",D._colorsTexture,G));const Kt=B.morphAttributes;if((Kt.position!==void 0||Kt.normal!==void 0||Kt.color!==void 0)&&A.update(D,B,Ut),(Yt||Me.receiveShadow!==D.receiveShadow)&&(Me.receiveShadow=D.receiveShadow,$e.setValue(R,"receiveShadow",D.receiveShadow)),(L.isMeshStandardMaterial||L.isMeshLambertMaterial||L.isMeshPhongMaterial)&&L.envMap===null&&M.environment!==null&&(pt.envMapIntensity.value=M.environmentIntensity),pt.dfgLUT!==void 0&&(pt.dfgLUT.value=Gu()),Yt){if($e.setValue(R,"toneMappingExposure",F.toneMappingExposure),Me.needsLights&&ro(pt,nn),Ee&&L.fog===!0&&Ce.refreshFogUniforms(pt,Ee),Ce.refreshMaterialUniforms(pt,L,J,z,S.state.transmissionRenderTarget[s.id]),Me.needsLights&&Me.lightProbeGrid){const rt=Me.lightProbeGrid;pt.probesSH.value=rt.texture,pt.probesMin.value.copy(rt.boundingBox.min),pt.probesMax.value.copy(rt.boundingBox.max),pt.probesResolution.value.copy(rt.resolution)}Hn.upload(R,Oi(Me),pt,G)}if(L.isShaderMaterial&&L.uniformsNeedUpdate===!0&&(Hn.upload(R,Oi(Me),pt,G),L.uniformsNeedUpdate=!1),L.isSpriteMaterial&&$e.setValue(R,"center",D.center),$e.setValue(R,"modelViewMatrix",D.modelViewMatrix),$e.setValue(R,"normalMatrix",D.normalMatrix),$e.setValue(R,"modelMatrix",D.matrixWorld),L.uniformsGroups!==void 0){const rt=L.uniformsGroups;for(let qt=0,an=rt.length;qt<an;qt++){const Hi=rt[qt];ee.update(Hi,Ut),ee.bind(Hi,Ut)}}return Ut}function ro(s,M){s.ambientLightColor.needsUpdate=M,s.lightProbe.needsUpdate=M,s.sunLights.needsUpdate=M,s.sunLightShadows.needsUpdate=M,s.directionalLights.needsUpdate=M,s.directionalLightShadows.needsUpdate=M,s.pointLights.needsUpdate=M,s.pointLightShadows.needsUpdate=M,s.spotLights.needsUpdate=M,s.spotLightShadows.needsUpdate=M,s.rectAreaLights.needsUpdate=M,s.hemisphereLights.needsUpdate=M}function oo(s){return s.isMeshLambertMaterial||s.isMeshToonMaterial||s.isMeshPhongMaterial||s.isMeshStandardMaterial||s.isShadowMaterial||s.isShaderMaterial&&s.lights===!0}this.getActiveCubeFace=function(){return $},this.getActiveMipmapLevel=function(){return Z},this.getRenderTarget=function(){return ae},this.setRenderTargetTextures=function(s,M,B){const L=y.get(s);L.__autoAllocateDepthBuffer=s.resolveDepthBuffer===!1,L.__autoAllocateDepthBuffer===!1&&(L.__useRenderToTexture=!1),y.get(s.texture).__webglTexture=M,y.get(s.depthTexture).__webglTexture=L.__autoAllocateDepthBuffer?void 0:B,L.__hasExternalTextures=!0},this.setRenderTargetFramebuffer=function(s,M){const B=y.get(s);B.__webglFramebuffer=M,B.__useDefaultFramebuffer=M===void 0},this.setRenderTarget=function(s,M=0,B=0){ae=s,$=M,Z=B;let L=null,D=!1,Ee=!1;if(s){const ve=y.get(s);if(ve.__useDefaultFramebuffer!==void 0){a.bindFramebuffer(R.FRAMEBUFFER,ve.__webglFramebuffer),ne.copy(s.viewport),Ue.copy(s.scissor),De=s.scissorTest,a.viewport(ne),a.scissor(Ue),a.setScissorTest(De),Q=-1;return}else if(ve.__webglFramebuffer===void 0)G.setupRenderTarget(s);else if(ve.__hasExternalTextures)G.rebindTextures(s,y.get(s.texture).__webglTexture,y.get(s.depthTexture).__webglTexture);else if(s.depthBuffer){const Oe=s.depthTexture;if(ve.__boundDepthTexture!==Oe){if(Oe!==null&&y.has(Oe)&&(s.width!==Oe.image.width||s.height!==Oe.image.height))throw new Error("THREE.WebGLRenderer: Attached DepthTexture is initialized to the incorrect size.");G.setupDepthRenderbuffer(s)}}const be=s.texture;(be.isData3DTexture||be.isDataArrayTexture||be.isCompressedArrayTexture)&&(Ee=!0);const we=y.get(s).__webglFramebuffer;s.isWebGLCubeRenderTarget?(Array.isArray(we[M])?L=we[M][B]:L=we[M],D=!0):s.samples>0&&G.useMultisampledRTT(s)===!1?L=y.get(s).__webglMultisampledFramebuffer:Array.isArray(we)?L=we[B]:L=we,ne.copy(s.viewport),Ue.copy(s.scissor),De=s.scissorTest}else ne.copy(Te).multiplyScalar(J).floor(),Ue.copy(Ve).multiplyScalar(J).floor(),De=ht;if(B!==0&&(L=j),a.bindFramebuffer(R.FRAMEBUFFER,L)&&a.drawBuffers(s,L),a.viewport(ne),a.scissor(Ue),a.setScissorTest(De),D){const ve=y.get(s.texture);R.framebufferTexture2D(R.FRAMEBUFFER,R.COLOR_ATTACHMENT0,R.TEXTURE_CUBE_MAP_POSITIVE_X+M,ve.__webglTexture,B)}else if(Ee){const ve=M;for(let be=0;be<s.textures.length;be++){const we=y.get(s.textures[be]);R.framebufferTextureLayer(R.FRAMEBUFFER,R.COLOR_ATTACHMENT0+be,we.__webglTexture,B,ve)}}else if(s!==null&&B!==0){const ve=y.get(s.texture);R.framebufferTexture2D(R.FRAMEBUFFER,R.COLOR_ATTACHMENT0,R.TEXTURE_2D,ve.__webglTexture,B)}Q=-1};function Bi(s){const M=y.get(s);return(M.__readFormat!==s.format||M.__readType!==s.type)&&(M.__readFormat=s.format,M.__readType=s.type,M.__formatReadable=p.textureFormatReadable(s.format),M.__typeReadable=p.textureTypeReadable(s.type)),M}this.readRenderTargetPixels=function(s,M,B,L,D,Ee,xe,ve=0){if(!(s&&s.isWebGLRenderTarget)){ct("WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let be=y.get(s).__webglFramebuffer;if(s.isWebGLCubeRenderTarget&&xe!==void 0&&(be=be[xe]),be){a.bindFramebuffer(R.FRAMEBUFFER,be);try{const we=s.textures[ve],Oe=we.format,Ge=we.type;s.textures.length>1&&R.readBuffer(R.COLOR_ATTACHMENT0+ve);const Ae=Bi(we);if(Ae.__formatReadable===!1){ct("WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}if(Ae.__typeReadable===!1){ct("WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}M>=0&&M<=s.width-L&&B>=0&&B<=s.height-D&&R.readPixels(M,B,L,D,de.convert(Oe),de.convert(Ge),Ee)}finally{const we=ae!==null?y.get(ae).__webglFramebuffer:null;a.bindFramebuffer(R.FRAMEBUFFER,we)}}},this.readRenderTargetPixelsAsync=async function(s,M,B,L,D,Ee,xe,ve=0){if(!(s&&s.isWebGLRenderTarget))throw new Error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");let be=y.get(s).__webglFramebuffer;if(s.isWebGLCubeRenderTarget&&xe!==void 0&&(be=be[xe]),be)if(M>=0&&M<=s.width-L&&B>=0&&B<=s.height-D){a.bindFramebuffer(R.FRAMEBUFFER,be);const we=s.textures[ve],Oe=we.format,Ge=we.type;s.textures.length>1&&R.readBuffer(R.COLOR_ATTACHMENT0+ve);const Ae=Bi(we);if(Ae.__formatReadable===!1)throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in RGBA or implementation defined format.");if(Ae.__typeReadable===!1)throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in UnsignedByteType or implementation defined type.");const Ze=R.createBuffer();R.bindBuffer(R.PIXEL_PACK_BUFFER,Ze),R.bufferData(R.PIXEL_PACK_BUFFER,Ee.byteLength,R.STREAM_READ),R.readPixels(M,B,L,D,de.convert(Oe),de.convert(Ge),0),R.bindBuffer(R.PIXEL_PACK_BUFFER,null);const _t=ae!==null?y.get(ae).__webglFramebuffer:null;a.bindFramebuffer(R.FRAMEBUFFER,_t);const lt=R.fenceSync(R.SYNC_GPU_COMMANDS_COMPLETE,0);return R.flush(),await fo(R,lt,4),R.bindBuffer(R.PIXEL_PACK_BUFFER,Ze),R.getBufferSubData(R.PIXEL_PACK_BUFFER,0,Ee),R.bindBuffer(R.PIXEL_PACK_BUFFER,null),R.deleteBuffer(Ze),R.deleteSync(lt),Ee}else throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: requested read bounds are out of range.")},this.copyFramebufferToTexture=function(s,M=null,B=0){const L=Math.pow(2,-B),D=Math.floor(s.image.width*L),Ee=Math.floor(s.image.height*L),xe=M!==null?M.x:0,ve=M!==null?M.y:0;G.setTexture2D(s,0),R.copyTexSubImage2D(R.TEXTURE_2D,B,0,0,xe,ve,D,Ee),a.unbindTexture()},this.copyTextureToTexture=function(s,M,B=null,L=null,D=0,Ee=0){let xe,ve,be,we,Oe,Ge,Ae,Ze,_t;const lt=s.isCompressedTexture?s.mipmaps[Ee]:s.image;if(B!==null)xe=B.max.x-B.min.x,ve=B.max.y-B.min.y,be=B.isBox3?B.max.z-B.min.z:1,we=B.min.x,Oe=B.min.y,Ge=B.isBox3?B.min.z:0;else{const pt=Math.pow(2,-D);xe=Math.floor(lt.width*pt),ve=Math.floor(lt.height*pt),s.isDataArrayTexture?be=lt.depth:s.isData3DTexture?be=Math.floor(lt.depth*pt):be=1,we=0,Oe=0,Ge=0}L!==null?(Ae=L.x,Ze=L.y,_t=L.z):(Ae=0,Ze=0,_t=0);const et=de.convert(M.format),bt=de.convert(M.type);let Me;M.isData3DTexture?(G.setTexture3D(M,0),Me=R.TEXTURE_3D):M.isDataArrayTexture||M.isCompressedArrayTexture?(G.setTexture2DArray(M,0),Me=R.TEXTURE_2D_ARRAY):(G.setTexture2D(M,0),Me=R.TEXTURE_2D),a.activeTexture(R.TEXTURE0),a.pixelStorei(R.UNPACK_FLIP_Y_WEBGL,M.flipY),a.pixelStorei(R.UNPACK_PREMULTIPLY_ALPHA_WEBGL,M.premultiplyAlpha),a.pixelStorei(R.UNPACK_ALIGNMENT,M.unpackAlignment);const At=a.getParameter(R.UNPACK_ROW_LENGTH),We=a.getParameter(R.UNPACK_IMAGE_HEIGHT),Ut=a.getParameter(R.UNPACK_SKIP_PIXELS),Ft=a.getParameter(R.UNPACK_SKIP_ROWS),Yt=a.getParameter(R.UNPACK_SKIP_IMAGES);a.pixelStorei(R.UNPACK_ROW_LENGTH,lt.width),a.pixelStorei(R.UNPACK_IMAGE_HEIGHT,lt.height),a.pixelStorei(R.UNPACK_SKIP_PIXELS,we),a.pixelStorei(R.UNPACK_SKIP_ROWS,Oe),a.pixelStorei(R.UNPACK_SKIP_IMAGES,Ge);const nn=s.isDataArrayTexture||s.isData3DTexture,$e=M.isDataArrayTexture||M.isData3DTexture;if(s.isDepthTexture){const pt=y.get(s),Kt=y.get(M),rt=y.get(pt.__renderTarget),qt=y.get(Kt.__renderTarget);a.bindFramebuffer(R.READ_FRAMEBUFFER,rt.__webglFramebuffer),a.bindFramebuffer(R.DRAW_FRAMEBUFFER,qt.__webglFramebuffer);for(let an=0;an<be;an++)nn&&(R.framebufferTextureLayer(R.READ_FRAMEBUFFER,R.COLOR_ATTACHMENT0,y.get(s).__webglTexture,D,Ge+an),R.framebufferTextureLayer(R.DRAW_FRAMEBUFFER,R.COLOR_ATTACHMENT0,y.get(M).__webglTexture,Ee,_t+an)),R.blitFramebuffer(we,Oe,xe,ve,Ae,Ze,xe,ve,R.DEPTH_BUFFER_BIT,R.NEAREST);a.bindFramebuffer(R.READ_FRAMEBUFFER,null),a.bindFramebuffer(R.DRAW_FRAMEBUFFER,null)}else if(D!==0||s.isRenderTargetTexture||y.has(s)){const pt=y.get(s),Kt=y.get(M);a.bindFramebuffer(R.READ_FRAMEBUFFER,w),a.bindFramebuffer(R.DRAW_FRAMEBUFFER,q);for(let rt=0;rt<be;rt++)nn?R.framebufferTextureLayer(R.READ_FRAMEBUFFER,R.COLOR_ATTACHMENT0,pt.__webglTexture,D,Ge+rt):R.framebufferTexture2D(R.READ_FRAMEBUFFER,R.COLOR_ATTACHMENT0,R.TEXTURE_2D,pt.__webglTexture,D),$e?R.framebufferTextureLayer(R.DRAW_FRAMEBUFFER,R.COLOR_ATTACHMENT0,Kt.__webglTexture,Ee,_t+rt):R.framebufferTexture2D(R.DRAW_FRAMEBUFFER,R.COLOR_ATTACHMENT0,R.TEXTURE_2D,Kt.__webglTexture,Ee),D!==0?R.blitFramebuffer(we,Oe,xe,ve,Ae,Ze,xe,ve,R.COLOR_BUFFER_BIT,R.NEAREST):$e?R.copyTexSubImage3D(Me,Ee,Ae,Ze,_t+rt,we,Oe,xe,ve):R.copyTexSubImage2D(Me,Ee,Ae,Ze,we,Oe,xe,ve);a.bindFramebuffer(R.READ_FRAMEBUFFER,null),a.bindFramebuffer(R.DRAW_FRAMEBUFFER,null)}else $e?s.isDataTexture||s.isData3DTexture?R.texSubImage3D(Me,Ee,Ae,Ze,_t,xe,ve,be,et,bt,lt.data):M.isCompressedArrayTexture?R.compressedTexSubImage3D(Me,Ee,Ae,Ze,_t,xe,ve,be,et,lt.data):R.texSubImage3D(Me,Ee,Ae,Ze,_t,xe,ve,be,et,bt,lt):s.isDataTexture?R.texSubImage2D(R.TEXTURE_2D,Ee,Ae,Ze,xe,ve,et,bt,lt.data):s.isCompressedTexture?R.compressedTexSubImage2D(R.TEXTURE_2D,Ee,Ae,Ze,lt.width,lt.height,et,lt.data):R.texSubImage2D(R.TEXTURE_2D,Ee,Ae,Ze,xe,ve,et,bt,lt);a.pixelStorei(R.UNPACK_ROW_LENGTH,At),a.pixelStorei(R.UNPACK_IMAGE_HEIGHT,We),a.pixelStorei(R.UNPACK_SKIP_PIXELS,Ut),a.pixelStorei(R.UNPACK_SKIP_ROWS,Ft),a.pixelStorei(R.UNPACK_SKIP_IMAGES,Yt),Ee===0&&M.generateMipmaps&&R.generateMipmap(Me),a.unbindTexture()},this.initRenderTarget=function(s){y.get(s).__webglFramebuffer===void 0&&G.setupRenderTarget(s)},this.initTexture=function(s){s.isCubeTexture?G.setTextureCube(s,0):s.isData3DTexture?G.setTexture3D(s,0):s.isDataArrayTexture||s.isCompressedArrayTexture?G.setTexture2DArray(s,0):G.setTexture2D(s,0),a.unbindTexture()},this.resetState=function(){$=0,Z=0,ae=null,a.reset(),Se.reset()},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return Vi}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(t){this._outputColorSpace=t;const n=this.getContext();n.drawingBufferColorSpace=dt._getDrawingBufferColorSpace(t),n.unpackColorSpace=dt._getUnpackColorSpace()}}ue.line={worldUnits:{value:1},linewidth:{value:1},resolution:{value:new tt},dashOffset:{value:0},dashScale:{value:1},dashSize:{value:1},gapSize:{value:1}};Pt.line={uniforms:bi.merge([ue.common,ue.fog,ue.line]),vertexShader:`
		#include <common>
		#include <color_pars_vertex>
		#include <fog_pars_vertex>
		#include <logdepthbuf_pars_vertex>
		#include <clipping_planes_pars_vertex>

		uniform float linewidth;
		uniform vec2 resolution;

		attribute vec3 instanceStart;
		attribute vec3 instanceEnd;

		attribute vec3 instanceColorStart;
		attribute vec3 instanceColorEnd;

		#ifdef WORLD_UNITS

			varying vec4 worldPos;
			varying vec3 worldStart;
			varying vec3 worldEnd;

			#ifdef USE_DASH

				varying vec2 vUv;

			#endif

		#else

			varying vec2 vUv;

		#endif

		#ifdef USE_DASH

			uniform float dashScale;
			attribute float instanceDistanceStart;
			attribute float instanceDistanceEnd;
			varying float vLineDistance;

		#endif

		float trimSegmentAlpha( const in vec4 start, const in vec4 end ) {

			// compute the interpolation factor needed to trim the segment so it terminates
			// between the camera plane and the near plane

			// conservative estimate of the near plane
			float a = projectionMatrix[ 2 ][ 2 ]; // 3nd entry in 3th column
			float b = projectionMatrix[ 3 ][ 2 ]; // 3nd entry in 4th column

			// we need different nearEstimate formula for reversed and default depth buffer
			// a is positive with a reversed depth buffer so it can be used for controlling the code flow
			float nearEstimate = ( a > 0.0 ) ? ( - b / ( a + 1.0 ) ) : ( - 0.5 * b / a );

			return ( nearEstimate - start.z ) / ( end.z - start.z );

		}

		void main() {

			#ifdef USE_COLOR

				vColor.xyz = ( position.y < 0.5 ) ? instanceColorStart : instanceColorEnd;

			#endif

			float aspect = resolution.x / resolution.y;

			// camera space
			vec4 start = modelViewMatrix * vec4( instanceStart, 1.0 );
			vec4 end = modelViewMatrix * vec4( instanceEnd, 1.0 );

			#ifdef USE_DASH

				float lineDistanceStart = dashScale * instanceDistanceStart;
				float lineDistanceEnd = dashScale * instanceDistanceEnd;

			#endif

			#ifdef WORLD_UNITS

				worldStart = start.xyz;
				worldEnd = end.xyz;

			#else

				vUv = uv;

			#endif

			// special case for perspective projection, and segments that terminate either in, or behind, the camera plane
			// clearly the gpu firmware has a way of addressing this issue when projecting into ndc space
			// but we need to perform ndc-space calculations in the shader, so we must address this issue directly
			// perhaps there is a more elegant solution -- WestLangley

			bool perspective = ( projectionMatrix[ 2 ][ 3 ] == - 1.0 ); // 4th entry in the 3rd column

			if ( perspective ) {

				if ( start.z < 0.0 && end.z >= 0.0 ) {

					float alpha = trimSegmentAlpha( start, end );
					end.xyz = mix( start.xyz, end.xyz, alpha );

					#ifdef USE_DASH

						lineDistanceEnd = mix( lineDistanceStart, lineDistanceEnd, alpha );

					#endif

				} else if ( end.z < 0.0 && start.z >= 0.0 ) {

					float alpha = trimSegmentAlpha( end, start );
					start.xyz = mix( end.xyz, start.xyz, alpha );

					#ifdef USE_DASH

						lineDistanceStart = mix( lineDistanceEnd, lineDistanceStart, alpha );

					#endif

				}

			}

			#ifdef USE_DASH

				vLineDistance = ( position.y < 0.5 ) ? lineDistanceStart : lineDistanceEnd;
				vUv = uv;

			#endif

			// clip space
			vec4 clipStart = projectionMatrix * start;
			vec4 clipEnd = projectionMatrix * end;

			// ndc space
			vec3 ndcStart = clipStart.xyz / clipStart.w;
			vec3 ndcEnd = clipEnd.xyz / clipEnd.w;

			// direction
			vec2 dir = ndcEnd.xy - ndcStart.xy;

			// account for clip-space aspect ratio
			dir.x *= aspect;
			dir = normalize( dir );

			#ifdef WORLD_UNITS

				vec3 worldDir = normalize( end.xyz - start.xyz );
				vec3 tmpFwd = normalize( mix( start.xyz, end.xyz, 0.5 ) );
				vec3 worldUp = normalize( cross( worldDir, tmpFwd ) );
				vec3 worldFwd = cross( worldDir, worldUp );
				worldPos = position.y < 0.5 ? start: end;

				// height offset
				float hw = linewidth * 0.5;
				worldPos.xyz += position.x < 0.0 ? hw * worldUp : - hw * worldUp;

				// don't extend the line if we're rendering dashes because we
				// won't be rendering the endcaps
				#ifndef USE_DASH

					// cap extension
					worldPos.xyz += position.y < 0.5 ? - hw * worldDir : hw * worldDir;

					// add width to the box
					worldPos.xyz += worldFwd * hw;

					// endcaps
					if ( position.y > 1.0 || position.y < 0.0 ) {

						worldPos.xyz -= worldFwd * 2.0 * hw;

					}

				#endif

				// project the worldpos
				vec4 clip = projectionMatrix * worldPos;

				// shift the depth of the projected points so the line
				// segments overlap neatly
				vec3 clipPose = ( position.y < 0.5 ) ? ndcStart : ndcEnd;
				clip.z = clipPose.z * clip.w;

			#else

				vec2 offset = vec2( dir.y, - dir.x );
				// undo aspect ratio adjustment
				dir.x /= aspect;
				offset.x /= aspect;

				// sign flip
				if ( position.x < 0.0 ) offset *= - 1.0;

				// endcaps
				if ( position.y < 0.0 ) {

					offset += - dir;

				} else if ( position.y > 1.0 ) {

					offset += dir;

				}

				// adjust for linewidth
				offset *= linewidth;

				// adjust for clip-space to screen-space conversion // maybe resolution should be based on viewport ...
				offset /= resolution.y;

				// select end
				vec4 clip = ( position.y < 0.5 ) ? clipStart : clipEnd;

				// back to clip space
				offset *= clip.w;

				clip.xy += offset;

			#endif

			gl_Position = clip;

			vec4 mvPosition = ( position.y < 0.5 ) ? start : end; // this is an approximation

			#include <logdepthbuf_vertex>
			#include <clipping_planes_vertex>
			#include <fog_vertex>

		}
		`,fragmentShader:`
		uniform vec3 diffuse;
		uniform float opacity;
		uniform float linewidth;

		#ifdef USE_DASH

			uniform float dashOffset;
			uniform float dashSize;
			uniform float gapSize;

		#endif

		varying float vLineDistance;

		#ifdef WORLD_UNITS

			varying vec4 worldPos;
			varying vec3 worldStart;
			varying vec3 worldEnd;

			#ifdef USE_DASH

				varying vec2 vUv;

			#endif

		#else

			varying vec2 vUv;

		#endif

		#include <common>
		#include <color_pars_fragment>
		#include <fog_pars_fragment>
		#include <logdepthbuf_pars_fragment>
		#include <clipping_planes_pars_fragment>

		vec2 closestLineToLine(vec3 p1, vec3 p2, vec3 p3, vec3 p4) {

			float mua;
			float mub;

			vec3 p13 = p1 - p3;
			vec3 p43 = p4 - p3;

			vec3 p21 = p2 - p1;

			float d1343 = dot( p13, p43 );
			float d4321 = dot( p43, p21 );
			float d1321 = dot( p13, p21 );
			float d4343 = dot( p43, p43 );
			float d2121 = dot( p21, p21 );

			float denom = d2121 * d4343 - d4321 * d4321;

			float numer = d1343 * d4321 - d1321 * d4343;

			mua = numer / denom;
			mua = clamp( mua, 0.0, 1.0 );
			mub = ( d1343 + d4321 * ( mua ) ) / d4343;
			mub = clamp( mub, 0.0, 1.0 );

			return vec2( mua, mub );

		}

		void main() {

			float alpha = opacity;
			vec4 diffuseColor = vec4( diffuse, alpha );

			#include <clipping_planes_fragment>

			#ifdef USE_DASH

				if ( vUv.y < - 1.0 || vUv.y > 1.0 ) discard; // discard endcaps

				if ( mod( vLineDistance + dashOffset, dashSize + gapSize ) > dashSize ) discard; // todo - FIX

			#endif

			#ifdef WORLD_UNITS

				// Find the closest points on the view ray and the line segment
				vec3 rayEnd = normalize( worldPos.xyz ) * 1e5;
				vec3 lineDir = worldEnd - worldStart;
				vec2 params = closestLineToLine( worldStart, worldEnd, vec3( 0.0, 0.0, 0.0 ), rayEnd );

				vec3 p1 = worldStart + lineDir * params.x;
				vec3 p2 = rayEnd * params.y;
				vec3 delta = p1 - p2;
				float len = length( delta );
				float norm = len / linewidth;

				#ifndef USE_DASH

					#ifdef USE_ALPHA_TO_COVERAGE

						float dnorm = fwidth( norm );
						alpha = 1.0 - smoothstep( 0.5 - dnorm, 0.5 + dnorm, norm );

					#else

						if ( norm > 0.5 ) {

							discard;

						}

					#endif

				#endif

			#else

				#ifdef USE_ALPHA_TO_COVERAGE

					// artifacts appear on some hardware if a derivative is taken within a conditional
					float a = vUv.x;
					float b = ( vUv.y > 0.0 ) ? vUv.y - 1.0 : vUv.y + 1.0;
					float len2 = a * a + b * b;
					float dlen = fwidth( len2 );

					if ( abs( vUv.y ) > 1.0 ) {

						alpha = 1.0 - smoothstep( 1.0 - dlen, 1.0 + dlen, len2 );

					}

				#else

					if ( abs( vUv.y ) > 1.0 ) {

						float a = vUv.x;
						float b = ( vUv.y > 0.0 ) ? vUv.y - 1.0 : vUv.y + 1.0;
						float len2 = a * a + b * b;

						if ( len2 > 1.0 ) discard;

					}

				#endif

			#endif

			#include <logdepthbuf_fragment>
			#include <color_fragment>

			gl_FragColor = vec4( diffuseColor.rgb, alpha );

			#include <tonemapping_fragment>
			#include <colorspace_fragment>
			#include <fog_fragment>
			#include <premultiplied_alpha_fragment>

		}
		`};class Vu extends Vt{constructor(t){super({type:"LineMaterial",uniforms:bi.clone(Pt.line.uniforms),vertexShader:Pt.line.vertexShader,fragmentShader:Pt.line.fragmentShader,clipping:!0}),this.isLineMaterial=!0,this.setValues(t)}get color(){return this.uniforms.diffuse.value}set color(t){this.uniforms.diffuse.value=t}get worldUnits(){return"WORLD_UNITS"in this.defines}set worldUnits(t){t===!0!==this.worldUnits&&(this.needsUpdate=!0),t===!0?this.defines.WORLD_UNITS="":delete this.defines.WORLD_UNITS}get linewidth(){return this.uniforms.linewidth.value}set linewidth(t){this.uniforms.linewidth&&(this.uniforms.linewidth.value=t)}get dashed(){return"USE_DASH"in this.defines}set dashed(t){t===!0!==this.dashed&&(this.needsUpdate=!0),t===!0?this.defines.USE_DASH="":delete this.defines.USE_DASH}get dashScale(){return this.uniforms.dashScale.value}set dashScale(t){this.uniforms.dashScale.value=t}get dashSize(){return this.uniforms.dashSize.value}set dashSize(t){this.uniforms.dashSize.value=t}get dashOffset(){return this.uniforms.dashOffset.value}set dashOffset(t){this.uniforms.dashOffset.value=t}get gapSize(){return this.uniforms.gapSize.value}set gapSize(t){this.uniforms.gapSize.value=t}get opacity(){return this.uniforms.opacity.value}set opacity(t){this.uniforms&&(this.uniforms.opacity.value=t)}get resolution(){return this.uniforms.resolution.value}set resolution(t){this.uniforms.resolution.value.copy(t)}get alphaToCoverage(){return"USE_ALPHA_TO_COVERAGE"in this.defines}set alphaToCoverage(t){this.defines&&(t===!0!==this.alphaToCoverage&&(this.needsUpdate=!0),t===!0?this.defines.USE_ALPHA_TO_COVERAGE="":delete this.defines.USE_ALPHA_TO_COVERAGE)}}const Mn=[{at:0,rgb:[0,255,200]},{at:.25,rgb:[0,255,0]},{at:.5,rgb:[255,255,0]},{at:.75,rgb:[255,128,0]},{at:1,rgb:[255,0,0]}],fi=[255,0,255];function Vr(e){if(e>1)return[fi[0],fi[1],fi[2]];const t=Math.max(0,e);for(let i=1;i<Mn.length;i++){const o=Mn[i];if(t<=o.at){const r=Mn[i-1],l=(t-r.at)/(o.at-r.at);return[0,1,2].map(u=>Math.round(r.rgb[u]+(o.rgb[u]-r.rgb[u])*l))}}const n=Mn[Mn.length-1].rgb;return[n[0],n[1],n[2]]}function Jp(e){const[t,n,i]=Vr(e);return`rgb(${t},${n},${i})`}function ku(e){const[t,n,i]=Vr(e);return t<<16|n<<8|i}function $p(e){return e==="stressRatio"?"":e==="vonMises"||e==="sigmaMax"||e==="tauMax"?"MPa":e==="moment"||e==="momentY"||e==="momentZ"||e==="torsion"?"kN·m":"kN"}let tn=!1;const zu=4096,An=new Map,Ei=new Map;function em(e){tn!==e&&(tn=e,An.clear(),Ei.clear())}const kr=()=>tn;function Wu(e){const t=e.trim();if(t[0]==="#"){let u=t.slice(1);if((u.length===3||u.length===4)&&(u=[...u].map(_=>_+_).join("")),u.length!==6&&u.length!==8)return null;const T=_=>parseInt(u.slice(_,_+2),16);return[T(0),T(2),T(4),u.length===8?T(6)/255:1]}const n=/^rgba?\(([^)]+)\)$/i.exec(t);if(!n)return Xu[t.toLowerCase()]??null;const i=n[1].split(/[\s,/]+/).filter(Boolean);if(i.length<3||i.length>4)return null;const o=u=>u.endsWith("%")?Number(u.slice(0,-1))*2.55:Number(u),r=u=>u.endsWith("%")?Number(u.slice(0,-1))/100:Number(u),l=[o(i[0]),o(i[1]),o(i[2]),i[3]===void 0?1:r(i[3])];return l.some(u=>Number.isNaN(u))?null:[...l.slice(0,3).map(u=>Math.min(255,Math.max(0,u))),Math.min(1,Math.max(0,l[3]))]}const Xu={white:[255,255,255,1],black:[0,0,0,1]};function Yu(e,t,n){e/=255,t/=255,n/=255;const i=Math.max(e,t,n),o=Math.min(e,t,n),r=(i+o)/2;if(i===o)return[0,0,r];const l=i-o,u=r>.5?l/(2-i-o):l/(i+o);return[(i===e?(t-n)/l+(t<n?6:0):i===t?(n-e)/l+2:(e-t)/l+4)/6,u,r]}function $a(e,t,n){if(t===0)return[n*255,n*255,n*255];const i=n<.5?n*(1+t):n+t-n*t,o=2*n-i,r=l=>(l<0&&(l+=1),l>1&&(l-=1),l<1/6?o+(i-o)*6*l:l<1/2?i:l<2/3?o+(i-o)*(2/3-l)*6:o);return[r(e+1/3)*255,r(e)*255,r(e-1/3)*255]}const Ku=.25;function qu([e,t,n]){const i=o=>{const r=o/255;return r<=.03928?r/12.92:((r+.055)/1.055)**2.4};return .2126*i(e)+.7152*i(t)+.0722*i(n)}function zr([e,t,n,i]){const[o,r,l]=Yu(e,t,n);let u=l;if(r<.22||l<.3)u=Math.min(.94,Math.max(.1,1.02-l));else for(u=Math.min(l,.42);u>.1&&qu($a(o,r,u))>Ku;)u-=.01;const[T,_,I]=$a(o,r,u);return[Math.round(T),Math.round(_),Math.round(I),i]}const Zu=([e,t,n,i])=>i===1?`rgb(${e}, ${t}, ${n})`:`rgba(${e}, ${t}, ${n}, ${i})`;function Ci(e){if(!tn)return e;const t=An.get(e);if(t)return t;const n=Wu(e),i=n?Zu(zr(n)):e;return An.size>=zu&&An.clear(),An.set(e,i),i}function ju(e){if(!tn)return e;const t=Ei.get(e);if(t!==void 0)return t;const[n,i,o]=zr([e>>16&255,e>>8&255,e&255,1]),r=n<<16|i<<8|o;return Ei.set(e,r),r}const Qu=["fillStyle","strokeStyle","shadowColor"],er=new WeakSet;function tr(e,t){for(let n=Object.getPrototypeOf(e);n;n=Object.getPrototypeOf(n)){const i=Object.getOwnPropertyDescriptor(n,t);if(i)return i.get&&i.set?i:void 0}}function Ju(e){if(!tn||er.has(e))return e;er.add(e);let t=new Map;const n=[],i=()=>{t=new Map,n.length=0};for(const _ of Qu){const I=tr(e,_);if(!I)continue;const{get:P,set:m}=I;Object.defineProperty(e,_,{configurable:!0,get(){const x=P.call(this),N=t.get(_);return N&&N.shown===x?N.given:x},set(x){m.call(this,typeof x=="string"?Ci(x):x),typeof x=="string"?t.set(_,{given:x,shown:P.call(this)}):t.delete(_)}})}const{save:o,restore:r}=e;if(e.save=function(){n.push(new Map(t)),o.call(this)},e.restore=function(){r.call(this);const _=n.pop();_&&(t=_)},typeof e.reset=="function"){const{reset:_}=e;e.reset=function(){_.call(this),i()}}const l=e.canvas;for(const _ of l?["width","height"]:[]){const I=tr(l,_);if(!I)continue;const{get:P,set:m}=I;Object.defineProperty(l,_,{configurable:!0,get(){return P.call(this)},set(x){m.call(this,x),i()}})}const u=l,T=_=>/^(?:width|height)$/i.test(String(_));if(typeof u?.setAttribute=="function"){const{setAttribute:_}=u;u.setAttribute=function(I,P){_.call(this,I,P),T(I)&&i()}}if(typeof u?.removeAttribute=="function"){const{removeAttribute:_}=u;u.removeAttribute=function(I){const P=typeof this.hasAttribute!="function"||this.hasAttribute(I);_.call(this,I),T(I)&&P&&i()}}return e}function tm(e,t,n){return tn?n:getComputedStyle(e).getPropertyValue(t).trim()||n}function $u(e,t=!1){const n=e.getContext("2d");return n&&!t?Ju(n):n}const nm=e=>$u(e,!0),Wr="stabileo-axial-swapped";function eh(){try{return re(typeof localStorage,"undefined",!1)&&re(localStorage.getItem(Wr),"1")}catch{return!1}}let Mi=Us(ys(Is(eh())),"swapped");const th={get swapped(){return Ur(Mi)},set swapped(e){Ds(Mi,e,!0);try{localStorage.setItem(Wr,e?"1":"0")}catch{}}};function im(e,t){return Ur(Mi)?{tension:t,compression:e}:{tension:e,compression:t}}const Mt={grid:"rgba(143, 163, 179, 0.13)",axis:"rgba(143, 163, 179, 0.32)",surface:"#0c1620",text:"#f4f7fa",textDim:"#8fa3b3",accent:"#e5482a",tension:"#e5482a",compression:"#2c6cb4",amber:"#d9a441",member:"#c7d3dd",memberTruss:"#9fb2c2",node:"#8fa3b3",neutralMember:"#8fa3b3",support:"#8fa3b3",selected:"#e5482a",deformed:"rgba(229, 72, 42, 0.85)",deformedFill:"rgba(229, 72, 42, 0.55)"};let Rn=null,Xr=null;function xt(e,t){return typeof document>"u"||kr()?t:getComputedStyle(document.documentElement).getPropertyValue(e).trim()||t}function nh(){const e=ih();return th.swapped?Xr??={...e,tension:e.compression,compression:e.tension}:e}function ih(){return Rn||(Rn={grid:xt("--st-canvas-grid",Mt.grid),axis:xt("--st-canvas-axis",Mt.axis),surface:xt("--st-bg",Mt.surface),text:xt("--st-text",Mt.text),textDim:xt("--st-text-2",Mt.textDim),accent:xt("--st-accent",Mt.accent),tension:xt("--st-tension",Mt.tension),compression:xt("--st-compression",Mt.compression),amber:xt("--st-amber-text",Mt.amber),member:xt("--st-model-member",Mt.member),memberTruss:xt("--st-model-truss",Mt.memberTruss),node:xt("--st-model-node",Mt.node),neutralMember:xt("--st-neutral",Mt.neutralMember),support:xt("--st-model-support",Mt.support),selected:xt("--st-selected",Mt.selected),deformed:xt("--st-model-deformed",Mt.deformed),deformedFill:xt("--st-model-deformed-fill",Mt.deformedFill)},Rn)}function am(){Rn=null,Xr=null}const rm={x:16729156,y:4521796,z:4491519},Gn={node:9413555,nodeSelected:15026218,nodeHovered:16054266,frame:13095901,frameWire:11057350,truss:10465986,elementSelected:15026218,elementHovered:16054266,support:9413555,load:15233119,moment:14263361,reaction:2795625,deformed:15026218,background:792096},Yr={...Gn},Kr={node:4148569,nodeHovered:989990,frame:3095624,frameWire:4148569,truss:5004136,elementHovered:989990,support:4148569,load:12597547,moment:10119942,reaction:1540159,deformed:13778463,background:15659765},qr={background:2830651};function om(e,t){return e?Kr.background:t==="editor"?qr.background:Yr.background}function sm(e,t="editor"){for(const[n,i]of Object.entries(Yr))Gn[n]=e?ju(i):i;e?Object.assign(Gn,Kr):t==="editor"&&Object.assign(Gn,qr)}function Pi(e){const t=i=>{const o=i.clone();return delete o.userData.shared,o},n=e.material;if(Array.isArray(n)){n.some(i=>i.userData?.shared)&&(e.material=n.map(i=>i.userData?.shared?t(i):i));return}n?.userData?.shared&&(e.material=t(n))}function ah(e,t){Pi(e);const n=e.material;(n instanceof Cs||n instanceof Vu)&&(n.color.setHex(t),n.needsUpdate=!0)}function lm(e,t){e.traverse(n=>{if(!(n instanceof yt)||n.userData?.pickingHelper||n.userData?.ghost)return;const i=n.userData.unlifted;if(t===!!i)return;t&&Pi(n);const o=n.material;o instanceof gi&&(t?(n.userData.unlifted={polygonOffset:o.polygonOffset,factor:o.polygonOffsetFactor,units:o.polygonOffsetUnits},o.polygonOffset=!0,o.polygonOffsetFactor=-1,o.polygonOffsetUnits=-4):(o.polygonOffset=i.polygonOffset,o.polygonOffsetFactor=i.factor,o.polygonOffsetUnits=i.units,delete n.userData.unlifted),o.needsUpdate=!0)})}function cm(e,t){e.traverse(n=>{if(!n.userData?.pickingHelper&&!n.userData?.sectionEdge&&!n.userData?.jointGlyph&&(n instanceof yt&&ah(n,t),n instanceof wr)){Pi(n);const i=n.material;i instanceof Rs&&(i.color.setHex(t),i.needsUpdate=!0)}})}function fm(e){let t=e;for(;t;){if(t.userData&&t.userData.type)return t.userData;t=t.parent}return null}const Zr={value:1};function dm(e){Zr.value=e}function jr(e,t=[1,1]){return e.onBeforeCompile=n=>{n.uniforms.uLabelScale=Zr,n.uniforms.uLabelShape={value:new tt(t[0],t[1])},n.vertexShader=`uniform float uLabelScale;
uniform vec2 uLabelShape;
`+n.vertexShader.replace("vec2 alignedPosition =",`scale *= uLabelScale * uLabelShape;
	vec2 alignedPosition =`)},e.customProgramCacheKey=()=>"stabileo-label-scale",e}const xn=96,rh=.72,nr=.65,um=.026;function oh(e,t){const n=document.createElement("canvas"),i=n.getContext("2d"),o=xn*rh;i.font=`bold ${o}px sans-serif`;const r=i.measureText?.(e)?.width??o*.6*e.length;n.width=Math.max(xn,Math.ceil(r+xn*.25)),n.height=xn;const l=n.getContext("2d");return l.fillStyle=Ci(t),l.font=`bold ${o}px sans-serif`,l.textAlign="center",l.textBaseline="middle",l.fillText(e,n.width/2,xn/2),n}const sh=256;function Qr(e,t,n){const i=document.createElement("canvas"),o=sh,r=i.getContext("2d");let l=n*(o/128);r.font=`bold ${l}px sans-serif`;const u=o*.96;let T=r.measureText?.(e)?.width??l*.6*e.length;T>u&&(l*=u/T,T=u),i.width=Math.min(o,Math.ceil(T+l*.5)),i.height=Math.min(o,Math.ceil(l*1.4));const _=i.getContext("2d");return _.fillStyle=Ci(t),_.font=`bold ${l}px sans-serif`,_.textAlign="center",_.textBaseline="middle",_.fillText(e,i.width/2,i.height/2),{canvas:i,shape:[i.width/o,i.height/o]}}function hm(e,t="#ffffff",n=36){const{canvas:i,shape:o}=Qr(e,t,n),r=new Lr(i),l=jr(new Dr({map:r,depthTest:!1,transparent:!0}),o),u=new Ri(l);return u.scale.set(.6,.6,1),u}const lh=4096,Zt=new Map,zn=new Map;function ch(e,t,n,i=!1){const o=`${kr()?"L|":""}${e}|${t}|${i?"strip":n}`,r=Zt.get(o);if(r)return Zt.delete(o),Zt.set(o,r),r;const l=i?null:Qr(e,t,n),u=l?l.canvas:oh(e,t),T=new Lr(u);if(T.userData.aspect=u.height>0?u.width/u.height:1,l&&(T.userData.shape=l.shape),Zt.set(o,T),Zt.size>lh){const _=Zt.keys().next().value,I=Zt.get(_);if(I){for(const P of["s|","w|","s|d","w|d"]){const m=`${I.uuid}|${P}`;zn.get(m)?.dispose(),zn.delete(m)}I.dispose()}Zt.delete(_)}return T}function pm(e,t="#ffffff",n=36,i=!1,o=!1){const r=ch(e,t,n,i),l=`${r.uuid}|${i?"s":"w"}|${o?"d":""}`;let u=zn.get(l);u||(u=jr(new Dr({map:r,depthTest:o,depthWrite:!1,transparent:!0,sizeAttenuation:!i}),i?[(r.userData.aspect||1)*nr,nr]:r.userData.shape??[1,1]),u.userData.shared=!0,zn.set(l,u));const T=new Ri(u);return T.scale.set(.6,.6,1),T.userData.sharedTexture=!0,T}function mm(e){return ku(e)}function ir(e){return e===null?Jr:e<=.5?2280550:e<=.9?8965154:e<=.95?12569617:e<=1?14526976:e<=1.1?16737792:15606306}const Jr=8947848;function fh(e,t=.55){const n=e>>16&255,i=e>>8&255,o=e&255,r=Math.round(.299*n+.587*i+.114*o),l=u=>Math.round(u+(r-u)*t);return l(n)<<16|l(i)<<8|l(o)}function _m(e){const t=e.ratio,n=(e.local==="ok"||e.local==="warn")&&e.status!==e.local;if(e.status==="unavailable")return{color:Jr,label:n&&t!==null?{text:`⊘ ${t.toFixed(2)}`,color:"#9a9a9a"}:null};if(e.status==="stale")return{color:fh(ir(t)),label:t!==null?{text:`⌛ ${t.toFixed(2)}`,color:"#b9b9a8"}:null};if(e.status==="fail"&&n)return{color:15606306,label:t!==null?{text:`✗ ⊘ ${t.toFixed(2)}`,color:"#ff4444"}:null};const i=ir(t);return t===null?{color:i,label:null}:e.status==="fail"||e.status==="provisional"?{color:i,label:{text:`✗ ${t.toFixed(2)}`,color:"#ff4444"}}:e.status==="warn"?{color:i,label:{text:`⚠ ${t.toFixed(2)}`,color:"#ffaa00"}}:{color:i,label:{text:t.toFixed(2),color:"#44ff88"}}}function gm(e){const{tension:t,compression:n}=nh();return e>1e-6?new nt(t).getHex():e<-1e-6?new nt(n).getHex():8947848}function vm(e){return e.userData.shared=!0,e}function dh(e){return e?.userData?.shared===!0}function on(e){e&&!dh(e)&&e.dispose()}function Sm(e){e.traverse(t=>{t instanceof yt&&(on(t.geometry),t.material instanceof gi?on(t.material):Array.isArray(t.material)&&t.material.forEach(n=>on(n))),t instanceof wr&&(on(t.geometry),t.material instanceof gi&&on(t.material)),t instanceof Ri&&(t.userData?.sharedTexture||t.material.map?.dispose(),on(t.material))})}const ar={type:"change"},wi={type:"start"},$r={type:"end"},Nn=new ws,rr=new lr,uh=Math.cos(70*Ls.DEG2RAD),gt=new ye,Rt=2*Math.PI,Qe={NONE:-1,ROTATE:0,DOLLY:1,PAN:2,TOUCH_ROTATE:3,TOUCH_PAN:4,TOUCH_DOLLY_PAN:5,TOUCH_DOLLY_ROTATE:6},di=1e-6;class Em extends Ps{constructor(t,n=null){super(t,n),this.state=Qe.NONE,this.target=new ye,this.cursor=new ye,this.minDistance=0,this.maxDistance=1/0,this.minZoom=0,this.maxZoom=1/0,this.minTargetRadius=0,this.maxTargetRadius=1/0,this.minPolarAngle=0,this.maxPolarAngle=Math.PI,this.minAzimuthAngle=-1/0,this.maxAzimuthAngle=1/0,this.enableDamping=!1,this.dampingFactor=.05,this.enableZoom=!0,this.zoomSpeed=1,this.enableRotate=!0,this.rotateSpeed=1,this.keyRotateSpeed=1,this.enablePan=!0,this.panSpeed=1,this.screenSpacePanning=!0,this.keyPanSpeed=7,this.zoomToCursor=!1,this.autoRotate=!1,this.autoRotateSpeed=2,this.keys={LEFT:"ArrowLeft",UP:"ArrowUp",RIGHT:"ArrowRight",BOTTOM:"ArrowDown"},this.mouseButtons={LEFT:un.ROTATE,MIDDLE:un.DOLLY,RIGHT:un.PAN},this.touches={ONE:fn.ROTATE,TWO:fn.DOLLY_PAN},this.target0=this.target.clone(),this.position0=this.object.position.clone(),this.zoom0=this.object.zoom,this._cursorStyle="auto",this._domElementKeyEvents=null,this._lastPosition=new ye,this._lastQuaternion=new Ca,this._lastTargetPosition=new ye,this._quat=new Ca().setFromUnitVectors(t.up,new ye(0,1,0)),this._quatInverse=this._quat.clone().invert(),this._spherical=new Pa,this._sphericalDelta=new Pa,this._scale=1,this._panOffset=new ye,this._rotateStart=new tt,this._rotateEnd=new tt,this._rotateDelta=new tt,this._panStart=new tt,this._panEnd=new tt,this._panDelta=new tt,this._dollyStart=new tt,this._dollyEnd=new tt,this._dollyDelta=new tt,this._dollyDirection=new ye,this._mouse=new tt,this._performCursorZoom=!1,this._pointers=[],this._pointerPositions={},this._controlActive=!1,this._onPointerMove=ph.bind(this),this._onPointerDown=hh.bind(this),this._onPointerUp=mh.bind(this),this._onContextMenu=xh.bind(this),this._onMouseWheel=vh.bind(this),this._onKeyDown=Sh.bind(this),this._onTouchStart=Eh.bind(this),this._onTouchMove=Mh.bind(this),this._onMouseDown=_h.bind(this),this._onMouseMove=gh.bind(this),this._interceptControlDown=Th.bind(this),this._interceptControlUp=bh.bind(this),this.domElement!==null&&this.connect(this.domElement),this.update()}set cursorStyle(t){this._cursorStyle=t,t==="grab"?this.domElement.style.cursor="grab":this.domElement.style.cursor="auto"}get cursorStyle(){return this._cursorStyle}connect(t){super.connect(t),this.domElement.addEventListener("pointerdown",this._onPointerDown),this.domElement.addEventListener("pointercancel",this._onPointerUp),this.domElement.addEventListener("contextmenu",this._onContextMenu),this.domElement.addEventListener("wheel",this._onMouseWheel,{passive:!1}),this.domElement.getRootNode().addEventListener("keydown",this._interceptControlDown,{passive:!0,capture:!0}),this.domElement.style.touchAction="none"}disconnect(){this.state=Qe.NONE,this.domElement.removeEventListener("pointerdown",this._onPointerDown),this.domElement.ownerDocument.removeEventListener("pointermove",this._onPointerMove),this.domElement.ownerDocument.removeEventListener("pointerup",this._onPointerUp),this.domElement.removeEventListener("pointercancel",this._onPointerUp),this.domElement.removeEventListener("wheel",this._onMouseWheel),this.domElement.removeEventListener("contextmenu",this._onContextMenu),this.stopListenToKeyEvents();const t=this.domElement.getRootNode();t.removeEventListener("keydown",this._interceptControlDown,{capture:!0}),t.removeEventListener("keyup",this._interceptControlUp,{capture:!0}),this._controlActive=!1,this._pointers.length=0,this._pointerPositions={},this.domElement.style.touchAction="",this.domElement.style.cursor="auto"}dispose(){this.disconnect()}getPolarAngle(){return this._spherical.phi}getAzimuthalAngle(){return this._spherical.theta}getDistance(){return this.object.position.distanceTo(this.target)}listenToKeyEvents(t){t.addEventListener("keydown",this._onKeyDown),this._domElementKeyEvents=t}stopListenToKeyEvents(){this._domElementKeyEvents!==null&&(this._domElementKeyEvents.removeEventListener("keydown",this._onKeyDown),this._domElementKeyEvents=null)}saveState(){this.target0.copy(this.target),this.position0.copy(this.object.position),this.zoom0=this.object.zoom}reset(){this.target.copy(this.target0),this.object.position.copy(this.position0),this.object.zoom=this.zoom0,this.object.updateProjectionMatrix(),this.dispatchEvent(ar),this.update(),this.state=Qe.NONE}pan(t,n){this._pan(t,n),this.update()}dollyIn(t){this._dollyIn(t),this.update()}dollyOut(t){this._dollyOut(t),this.update()}rotateLeft(t){this._rotateLeft(t),this.update()}rotateUp(t){this._rotateUp(t),this.update()}update(t=null){const n=this.object.position;gt.copy(n).sub(this.target),gt.applyQuaternion(this._quat),this._spherical.setFromVector3(gt),this.autoRotate&&this.state===Qe.NONE&&this._rotateLeft(this._getAutoRotationAngle(t)),this.enableDamping?(this._spherical.theta+=this._sphericalDelta.theta*this.dampingFactor,this._spherical.phi+=this._sphericalDelta.phi*this.dampingFactor):(this._spherical.theta+=this._sphericalDelta.theta,this._spherical.phi+=this._sphericalDelta.phi);let i=this.minAzimuthAngle,o=this.maxAzimuthAngle;isFinite(i)&&isFinite(o)&&(i<-Math.PI?i+=Rt:i>Math.PI&&(i-=Rt),o<-Math.PI?o+=Rt:o>Math.PI&&(o-=Rt),i<=o?this._spherical.theta=Math.max(i,Math.min(o,this._spherical.theta)):this._spherical.theta=this._spherical.theta>(i+o)/2?Math.max(i,this._spherical.theta):Math.min(o,this._spherical.theta)),this._spherical.phi=Math.max(this.minPolarAngle,Math.min(this.maxPolarAngle,this._spherical.phi)),this._spherical.makeSafe(),this.enableDamping===!0?this.target.addScaledVector(this._panOffset,this.dampingFactor):this.target.add(this._panOffset),this.target.sub(this.cursor),this.target.clampLength(this.minTargetRadius,this.maxTargetRadius),this.target.add(this.cursor);let r=!1;if(this.zoomToCursor&&this._performCursorZoom||this.object.isOrthographicCamera)this._spherical.radius=this._clampDistance(this._spherical.radius);else{const l=this._spherical.radius;this._spherical.radius=this._clampDistance(this._spherical.radius*this._scale),r=l!=this._spherical.radius}if(gt.setFromSpherical(this._spherical),gt.applyQuaternion(this._quatInverse),n.copy(this.target).add(gt),this.object.lookAt(this.target),this.enableDamping===!0?(this._sphericalDelta.theta*=1-this.dampingFactor,this._sphericalDelta.phi*=1-this.dampingFactor,this._panOffset.multiplyScalar(1-this.dampingFactor)):(this._sphericalDelta.set(0,0,0),this._panOffset.set(0,0,0)),this.zoomToCursor&&this._performCursorZoom){let l=null;if(this.object.isPerspectiveCamera){const u=gt.length();l=this._clampDistance(u*this._scale);const T=u-l;this.object.position.addScaledVector(this._dollyDirection,T),this.object.updateMatrixWorld(),r=!!T}else if(this.object.isOrthographicCamera){const u=new ye(this._mouse.x,this._mouse.y,0);u.unproject(this.object);const T=this.object.zoom;this.object.zoom=Math.max(this.minZoom,Math.min(this.maxZoom,this.object.zoom/this._scale)),this.object.updateProjectionMatrix(),r=T!==this.object.zoom;const _=new ye(this._mouse.x,this._mouse.y,0);_.unproject(this.object),this.object.position.sub(_).add(u),this.object.updateMatrixWorld(),l=gt.length()}else console.warn("WARNING: OrbitControls.js encountered an unknown camera type - zoom to cursor disabled."),this.zoomToCursor=!1;l!==null&&(this.screenSpacePanning?this.target.set(0,0,-1).transformDirection(this.object.matrix).multiplyScalar(l).add(this.object.position):(Nn.origin.copy(this.object.position),Nn.direction.set(0,0,-1).transformDirection(this.object.matrix),Math.abs(this.object.up.dot(Nn.direction))<uh?this.object.lookAt(this.target):(rr.setFromNormalAndCoplanarPoint(this.object.up,this.target),Nn.intersectPlane(rr,this.target))))}else if(this.object.isOrthographicCamera){const l=this.object.zoom;this.object.zoom=Math.max(this.minZoom,Math.min(this.maxZoom,this.object.zoom/this._scale)),l!==this.object.zoom&&(this.object.updateProjectionMatrix(),r=!0)}return this._scale=1,this._performCursorZoom=!1,r||this._lastPosition.distanceToSquared(this.object.position)>di||8*(1-this._lastQuaternion.dot(this.object.quaternion))>di||this._lastTargetPosition.distanceToSquared(this.target)>di?(this.dispatchEvent(ar),this._lastPosition.copy(this.object.position),this._lastQuaternion.copy(this.object.quaternion),this._lastTargetPosition.copy(this.target),!0):!1}_getAutoRotationAngle(t){return t!==null?Rt/60*this.autoRotateSpeed*t:Rt/60/60*this.autoRotateSpeed}_getZoomScale(t){const n=Math.abs(t*.01);return Math.pow(.95,this.zoomSpeed*n)}_rotateLeft(t){this._sphericalDelta.theta-=t}_rotateUp(t){this._sphericalDelta.phi-=t}_panLeft(t,n){gt.setFromMatrixColumn(n,0),gt.multiplyScalar(-t),this._panOffset.add(gt)}_panUp(t,n){this.screenSpacePanning===!0?gt.setFromMatrixColumn(n,1):(gt.setFromMatrixColumn(n,0),gt.crossVectors(this.object.up,gt)),gt.multiplyScalar(t),this._panOffset.add(gt)}_pan(t,n){const i=this.domElement;if(this.object.isPerspectiveCamera){const o=this.object.position;gt.copy(o).sub(this.target);let r=gt.length();r*=Math.tan(this.object.fov/2*Math.PI/180),this._panLeft(2*t*r/i.clientHeight,this.object.matrix),this._panUp(2*n*r/i.clientHeight,this.object.matrix)}else this.object.isOrthographicCamera?(this._panLeft(t*(this.object.right-this.object.left)/this.object.zoom/i.clientWidth,this.object.matrix),this._panUp(n*(this.object.top-this.object.bottom)/this.object.zoom/i.clientHeight,this.object.matrix)):(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - pan disabled."),this.enablePan=!1)}_dollyOut(t){this.object.isPerspectiveCamera||this.object.isOrthographicCamera?this._scale/=t:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),this.enableZoom=!1)}_dollyIn(t){this.object.isPerspectiveCamera||this.object.isOrthographicCamera?this._scale*=t:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),this.enableZoom=!1)}_updateZoomParameters(t,n){if(!this.zoomToCursor)return;this._performCursorZoom=!0;const i=this.domElement.getBoundingClientRect(),o=t-i.left,r=n-i.top,l=i.width,u=i.height;this._mouse.x=o/l*2-1,this._mouse.y=-(r/u)*2+1,this._dollyDirection.set(this._mouse.x,this._mouse.y,1).unproject(this.object).sub(this.object.position).normalize()}_clampDistance(t){return Math.max(this.minDistance,Math.min(this.maxDistance,t))}_handleMouseDownRotate(t){this._rotateStart.set(t.clientX,t.clientY)}_handleMouseDownDolly(t){this._updateZoomParameters(t.clientX,t.clientX),this._dollyStart.set(t.clientX,t.clientY)}_handleMouseDownPan(t){this._panStart.set(t.clientX,t.clientY)}_handleMouseMoveRotate(t){this._rotateEnd.set(t.clientX,t.clientY),this._rotateDelta.subVectors(this._rotateEnd,this._rotateStart).multiplyScalar(this.rotateSpeed);const n=this.domElement;this._rotateLeft(Rt*this._rotateDelta.x/n.clientHeight),this._rotateUp(Rt*this._rotateDelta.y/n.clientHeight),this._rotateStart.copy(this._rotateEnd),this.update()}_handleMouseMoveDolly(t){this._dollyEnd.set(t.clientX,t.clientY),this._dollyDelta.subVectors(this._dollyEnd,this._dollyStart),this._dollyDelta.y>0?this._dollyOut(this._getZoomScale(this._dollyDelta.y)):this._dollyDelta.y<0&&this._dollyIn(this._getZoomScale(this._dollyDelta.y)),this._dollyStart.copy(this._dollyEnd),this.update()}_handleMouseMovePan(t){this._panEnd.set(t.clientX,t.clientY),this._panDelta.subVectors(this._panEnd,this._panStart).multiplyScalar(this.panSpeed),this._pan(this._panDelta.x,this._panDelta.y),this._panStart.copy(this._panEnd),this.update()}_handleMouseWheel(t){this._updateZoomParameters(t.clientX,t.clientY),t.deltaY<0?this._dollyIn(this._getZoomScale(t.deltaY)):t.deltaY>0&&this._dollyOut(this._getZoomScale(t.deltaY)),this.update()}_handleKeyDown(t){let n=!1;switch(t.code){case this.keys.UP:t.ctrlKey||t.metaKey||t.shiftKey?this.enableRotate&&this._rotateUp(Rt*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(0,this.keyPanSpeed),n=!0;break;case this.keys.BOTTOM:t.ctrlKey||t.metaKey||t.shiftKey?this.enableRotate&&this._rotateUp(-Rt*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(0,-this.keyPanSpeed),n=!0;break;case this.keys.LEFT:t.ctrlKey||t.metaKey||t.shiftKey?this.enableRotate&&this._rotateLeft(Rt*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(this.keyPanSpeed,0),n=!0;break;case this.keys.RIGHT:t.ctrlKey||t.metaKey||t.shiftKey?this.enableRotate&&this._rotateLeft(-Rt*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(-this.keyPanSpeed,0),n=!0;break}n&&(t.preventDefault(),this.update())}_handleTouchStartRotate(t){if(this._pointers.length===1)this._rotateStart.set(t.pageX,t.pageY);else{const n=this._getSecondPointerPosition(t),i=.5*(t.pageX+n.x),o=.5*(t.pageY+n.y);this._rotateStart.set(i,o)}}_handleTouchStartPan(t){if(this._pointers.length===1)this._panStart.set(t.pageX,t.pageY);else{const n=this._getSecondPointerPosition(t),i=.5*(t.pageX+n.x),o=.5*(t.pageY+n.y);this._panStart.set(i,o)}}_handleTouchStartDolly(t){const n=this._getSecondPointerPosition(t),i=t.pageX-n.x,o=t.pageY-n.y,r=Math.sqrt(i*i+o*o);this._dollyStart.set(0,r)}_handleTouchStartDollyPan(t){this.enableZoom&&this._handleTouchStartDolly(t),this.enablePan&&this._handleTouchStartPan(t)}_handleTouchStartDollyRotate(t){this.enableZoom&&this._handleTouchStartDolly(t),this.enableRotate&&this._handleTouchStartRotate(t)}_handleTouchMoveRotate(t){if(this._pointers.length==1)this._rotateEnd.set(t.pageX,t.pageY);else{const i=this._getSecondPointerPosition(t),o=.5*(t.pageX+i.x),r=.5*(t.pageY+i.y);this._rotateEnd.set(o,r)}this._rotateDelta.subVectors(this._rotateEnd,this._rotateStart).multiplyScalar(this.rotateSpeed);const n=this.domElement;this._rotateLeft(Rt*this._rotateDelta.x/n.clientHeight),this._rotateUp(Rt*this._rotateDelta.y/n.clientHeight),this._rotateStart.copy(this._rotateEnd)}_handleTouchMovePan(t){if(this._pointers.length===1)this._panEnd.set(t.pageX,t.pageY);else{const n=this._getSecondPointerPosition(t),i=.5*(t.pageX+n.x),o=.5*(t.pageY+n.y);this._panEnd.set(i,o)}this._panDelta.subVectors(this._panEnd,this._panStart).multiplyScalar(this.panSpeed),this._pan(this._panDelta.x,this._panDelta.y),this._panStart.copy(this._panEnd)}_handleTouchMoveDolly(t){const n=this._getSecondPointerPosition(t),i=t.pageX-n.x,o=t.pageY-n.y,r=Math.sqrt(i*i+o*o);this._dollyEnd.set(0,r),this._dollyDelta.set(0,Math.pow(this._dollyEnd.y/this._dollyStart.y,this.zoomSpeed)),this._dollyOut(this._dollyDelta.y),this._dollyStart.copy(this._dollyEnd);const l=(t.pageX+n.x)*.5,u=(t.pageY+n.y)*.5;this._updateZoomParameters(l,u)}_handleTouchMoveDollyPan(t){this.enableZoom&&this._handleTouchMoveDolly(t),this.enablePan&&this._handleTouchMovePan(t)}_handleTouchMoveDollyRotate(t){this.enableZoom&&this._handleTouchMoveDolly(t),this.enableRotate&&this._handleTouchMoveRotate(t)}_addPointer(t){this._pointers.push(t.pointerId)}_removePointer(t){delete this._pointerPositions[t.pointerId];for(let n=0;n<this._pointers.length;n++)if(this._pointers[n]==t.pointerId){this._pointers.splice(n,1);return}}_isTrackingPointer(t){for(let n=0;n<this._pointers.length;n++)if(this._pointers[n]==t.pointerId)return!0;return!1}_trackPointer(t){let n=this._pointerPositions[t.pointerId];n===void 0&&(n=new tt,this._pointerPositions[t.pointerId]=n),n.set(t.pageX,t.pageY)}_getSecondPointerPosition(t){const n=t.pointerId===this._pointers[0]?this._pointers[1]:this._pointers[0];return this._pointerPositions[n]}_customWheelEvent(t){const n=t.deltaMode,i={clientX:t.clientX,clientY:t.clientY,deltaY:t.deltaY};switch(n){case 1:i.deltaY*=16;break;case 2:i.deltaY*=100;break}return t.ctrlKey&&!this._controlActive&&(i.deltaY*=10),i}}function hh(e){this.enabled!==!1&&(this._pointers.length===0&&(this.domElement.setPointerCapture(e.pointerId),this.domElement.ownerDocument.addEventListener("pointermove",this._onPointerMove),this.domElement.ownerDocument.addEventListener("pointerup",this._onPointerUp)),!this._isTrackingPointer(e)&&(this._addPointer(e),e.pointerType==="touch"?this._onTouchStart(e):this._onMouseDown(e),this._cursorStyle==="grab"&&(this.domElement.style.cursor="grabbing")))}function ph(e){this.enabled!==!1&&(e.pointerType==="touch"?this._onTouchMove(e):this._onMouseMove(e))}function mh(e){switch(this._removePointer(e),this._pointers.length){case 0:this.domElement.releasePointerCapture(e.pointerId),this.domElement.ownerDocument.removeEventListener("pointermove",this._onPointerMove),this.domElement.ownerDocument.removeEventListener("pointerup",this._onPointerUp),this.dispatchEvent($r),this.state=Qe.NONE,this._cursorStyle==="grab"&&(this.domElement.style.cursor="grab");break;case 1:const t=this._pointers[0],n=this._pointerPositions[t];this._onTouchStart({pointerId:t,pageX:n.x,pageY:n.y});break}}function _h(e){let t;switch(e.button){case 0:t=this.mouseButtons.LEFT;break;case 1:t=this.mouseButtons.MIDDLE;break;case 2:t=this.mouseButtons.RIGHT;break;default:t=-1}switch(t){case un.DOLLY:if(this.enableZoom===!1)return;this._handleMouseDownDolly(e),this.state=Qe.DOLLY;break;case un.ROTATE:if(e.ctrlKey||e.metaKey||e.shiftKey){if(this.enablePan===!1)return;this._handleMouseDownPan(e),this.state=Qe.PAN}else{if(this.enableRotate===!1)return;this._handleMouseDownRotate(e),this.state=Qe.ROTATE}break;case un.PAN:if(e.ctrlKey||e.metaKey||e.shiftKey){if(this.enableRotate===!1)return;this._handleMouseDownRotate(e),this.state=Qe.ROTATE}else{if(this.enablePan===!1)return;this._handleMouseDownPan(e),this.state=Qe.PAN}break;default:this.state=Qe.NONE}this.state!==Qe.NONE&&this.dispatchEvent(wi)}function gh(e){switch(this.state){case Qe.ROTATE:if(this.enableRotate===!1)return;this._handleMouseMoveRotate(e);break;case Qe.DOLLY:if(this.enableZoom===!1)return;this._handleMouseMoveDolly(e);break;case Qe.PAN:if(this.enablePan===!1)return;this._handleMouseMovePan(e);break}}function vh(e){this.enabled===!1||this.enableZoom===!1||this.state!==Qe.NONE||(e.preventDefault(),this.dispatchEvent(wi),this._handleMouseWheel(this._customWheelEvent(e)),this.dispatchEvent($r))}function Sh(e){this.enabled!==!1&&this._handleKeyDown(e)}function Eh(e){switch(this._trackPointer(e),this._pointers.length){case 1:switch(this.touches.ONE){case fn.ROTATE:if(this.enableRotate===!1)return;this._handleTouchStartRotate(e),this.state=Qe.TOUCH_ROTATE;break;case fn.PAN:if(this.enablePan===!1)return;this._handleTouchStartPan(e),this.state=Qe.TOUCH_PAN;break;default:this.state=Qe.NONE}break;case 2:switch(this.touches.TWO){case fn.DOLLY_PAN:if(this.enableZoom===!1&&this.enablePan===!1)return;this._handleTouchStartDollyPan(e),this.state=Qe.TOUCH_DOLLY_PAN;break;case fn.DOLLY_ROTATE:if(this.enableZoom===!1&&this.enableRotate===!1)return;this._handleTouchStartDollyRotate(e),this.state=Qe.TOUCH_DOLLY_ROTATE;break;default:this.state=Qe.NONE}break;default:this.state=Qe.NONE}this.state!==Qe.NONE&&this.dispatchEvent(wi)}function Mh(e){switch(this._trackPointer(e),this.state){case Qe.TOUCH_ROTATE:if(this.enableRotate===!1)return;this._handleTouchMoveRotate(e),this.update();break;case Qe.TOUCH_PAN:if(this.enablePan===!1)return;this._handleTouchMovePan(e),this.update();break;case Qe.TOUCH_DOLLY_PAN:if(this.enableZoom===!1&&this.enablePan===!1)return;this._handleTouchMoveDollyPan(e),this.update();break;case Qe.TOUCH_DOLLY_ROTATE:if(this.enableZoom===!1&&this.enableRotate===!1)return;this._handleTouchMoveDollyRotate(e),this.update();break;default:this.state=Qe.NONE}}function xh(e){this.enabled!==!1&&e.preventDefault()}function Th(e){e.key==="Control"&&(this._controlActive=!0,this.domElement.getRootNode().addEventListener("keyup",this._interceptControlUp,{passive:!0,capture:!0}))}function bh(e){e.key==="Control"&&(this._controlActive=!1,this.domElement.getRootNode().removeEventListener("keyup",this._interceptControlUp,{passive:!0,capture:!0}))}function Mm(e){const t=new Map,n=new Map;for(const o of e)for(const r of o.nodes)t.set(r,(t.get(r)??0)+o.value),n.set(r,(n.get(r)??0)+1);const i=new Map;for(const[o,r]of t)i.set(o,r/n.get(o));return i}function xm(e,t){return t.auto||!(Number.isFinite(t.min)&&Number.isFinite(t.max))||t.max<=t.min?e:{min:t.min,max:t.max}}function Tm(e,t,n,i){if(i<=0||!(n>t))return e;const o=Math.max(0,Math.min(1,(e-t)/(n-t))),r=Math.min(i-1,Math.floor(o*i));return t+(r+.5)/i*(n-t)}function bm(e,t,n){return n<=0?[]:Array.from({length:n+1},(i,o)=>e+o/n*(t-e))}function Am(e,t,n){const i=n-t,o=i>1e-12?Math.max(0,Math.min(1,(e-t)/i)):.5,r=new nt,l=[[.1,.2,.85],[.1,.75,.9],[.2,.8,.25],[.95,.9,.15],[.9,.15,.1]],u=o*(l.length-1),T=Math.min(l.length-2,Math.floor(u)),_=u-T,I=l[T],P=l[T+1];return r.setRGB(I[0]+(P[0]-I[0])*_,I[1]+(P[1]-I[1])*_,I[2]+(P[2]-I[2])*_),r.getHex()}oe[he]="src/components/ribbon/Icon.svelte";var Ah=me(_e('<path d="M12 3l7 4v8l-7 4-7-4V7z"></path><path d="M12 3v8l7-4M12 11l-7-4M12 11v8"></path>',1),oe[he],[[48,4],[49,4]]),Rh=me(_e('<path d="M4 11l8-7 8 7"></path><path d="M6 9.5V20h4.5v-5h3v5H18V9.5"></path>',1),oe[he],[[51,4],[52,4]]),Ch=me(_e('<path d="M7 5v14M12 5v14M17 5v14"></path>'),oe[he],[[54,4]]),Ph=me(_e('<rect x="3" y="4" width="18" height="16" rx="2"></rect><path d="M9 4v16M5 8h2M5 11h2"></path>',1),oe[he],[[56,4],[57,4]]),wh=me(_e('<rect x="3" y="4" width="18" height="16" rx="2"></rect><path d="M15 4v16M17 8h2M17 11h2"></path>',1),oe[he],[[59,4],[60,4]]),Lh=me(_e('<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"></path><path d="M3.5 4.5V9H8"></path><path d="M12 7.5V12l3 2"></path>',1),oe[he],[[62,4],[63,4],[64,4]]),Dh=me(_e('<path d="M6 5v14M18 6l-8.5 6 8.5 6z"></path>'),oe[he],[[66,4]]),Uh=me(_e('<path d="M18 5v14M6 6l8.5 6L6 18z"></path>'),oe[he],[[68,4]]),yh=me(_e('<path d="M15 6l-6 6 6 6"></path>'),oe[he],[[70,4]]),Ih=me(_e('<path d="M9 6l6 6-6 6"></path>'),oe[he],[[72,4]]),Nh=me(_e('<path d="M7 3h7l5 5v13H7z"></path><path d="M14 3v5h5"></path>',1),oe[he],[[74,4],[75,4]]),Oh=me(_e('<path d="M12 4v16M4 12h16M12 4l-2.5 2.5M12 4l2.5 2.5M12 20l-2.5-2.5M12 20l2.5-2.5M4 12l2.5-2.5M4 12l2.5 2.5M20 12l-2.5-2.5M20 12l-2.5 2.5"></path>'),oe[he],[[78,4]]),Fh=me(_e('<path d="M5 3l6.5 16 2.2-6.4 6.3-2.2z"></path>'),oe[he],[[81,4]]),Bh=me(_e('<path d="M12 3v18M3 12h18"></path><path d="M12 3l-2.4 2.6M12 3l2.4 2.6M12 21l-2.4-2.6M12 21l2.4-2.6"></path><path d="M3 12l2.6-2.4M3 12l2.6 2.4M21 12l-2.6-2.4M21 12l-2.6 2.4"></path>',1),oe[he],[[84,4],[85,4],[86,4]]),Hh=me(_e('<circle cx="6.5" cy="17.5" r="2.4" stroke-dasharray="1.6 1.6"></circle><path d="M8.6 15.4l5.2-5.2M13.8 10.2h-3.9M13.8 10.2v3.9"></path><circle cx="17" cy="7" r="3"></circle>',1),oe[he],[[89,4],[90,4],[91,4]]),Gh=me(_e('<rect x="3.5" y="4.5" width="17" height="15" rx="1"></rect><path d="M9 4.5v15M15 4.5v15M3.5 9.5h17M3.5 14.5h17"></path>',1),oe[he],[[94,4],[95,4]]),Vh=me(_e('<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"></path><path d="M12 3v18M4 7.5l8 4.5 8-4.5"></path>',1),oe[he],[[98,4],[99,4]]),kh=me(_e('<circle cx="12" cy="12" r="3"></circle><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"></path>',1),oe[he],[[102,4],[103,4]]),zh=me(_e('<path d="M6.6 17.4L17.4 6.6"></path><circle cx="5" cy="19" r="2"></circle><circle cx="19" cy="5" r="2"></circle>',1),oe[he],[[106,4],[107,4],[108,4]]),Wh=me(_e('<rect x="4.5" y="4.5" width="15" height="15" rx="1.5"></rect><path d="M7 15.5L15.5 7"></path><path d="M10.5 17.5L17.5 10.5"></path>',1),oe[he],[[112,4],[113,4],[114,4]]),Xh=me(_e('<path d="M6 5.5h12"></path><path d="M6 18.5h12"></path><path d="M12 5.5v13"></path>',1),oe[he],[[118,4],[119,4],[120,4]]),Yh=me(_e('<path d="M12 6l6 9H6z"></path><path d="M3.5 15h17"></path><path d="M6 15l-1.8 3M11 15l-1.8 3M16 15l-1.8 3M21 15l-1.8 3"></path>',1),oe[he],[[123,4],[124,4],[125,4]]),Kh=me(_e('<path d="M12 3v12"></path><path d="M8.4 11.6L12 15.4l3.6-3.8"></path><path d="M4 19.5h16"></path>',1),oe[he],[[128,4],[129,4],[130,4]]),qh=me(_e('<path d="M7 4.5l12 7.5-12 7.5z"></path>'),oe[he],[[132,4]]),Zh=me(_e('<path d="M4 7h10M18 7h2M4 12h4M12 12h8M4 17h9M17 17h3"></path><circle cx="16" cy="7" r="2"></circle><circle cx="10" cy="12" r="2"></circle><circle cx="15" cy="17" r="2"></circle>',1),oe[he],[[135,4],[136,4],[137,4],[138,4]]),jh=me(_e('<path d="M9 7v14M17 7v14M3 11h16M3 18h16" stroke-dasharray="2.6 1.6"></path><circle cx="9" cy="4.5" r="2"></circle><circle cx="17" cy="4.5" r="2"></circle>',1),oe[he],[[141,4],[142,4],[143,4]]),Qh=me(_e('<rect x="3.5" y="11.5" width="8" height="8" rx="1"></rect><rect x="12.5" y="4.5" width="8" height="8" rx="1" stroke-dasharray="2 1.6"></rect><path d="M8 9.5V7.5a2 2 0 0 1 2-2h1M9.5 4l1.8 1.5-1.8 1.5"></path>',1),oe[he],[[146,4],[147,4],[148,4]]),Jh=me(_e('<rect x="5.5" y="10.5" width="13" height="9.5" rx="1.6"></rect><path d="M8.5 10.5V7.8a3.5 3.5 0 0 1 7 0v2.7"></path>',1),oe[he],[[150,4],[151,4]]),$h=me(_e('<rect x="5.5" y="10.5" width="13" height="9.5" rx="1.6"></rect><path d="M8.5 10.5V7.8a3.5 3.5 0 0 1 6.8-1.2"></path>',1),oe[he],[[153,4],[154,4]]),ep=me(_e('<circle cx="6" cy="18" r="2.4"></circle><circle cx="6" cy="6" r="2.4"></circle><path d="M8 7.4L20 16.5M8 16.6L20 7.5"></path>',1),oe[he],[[157,4],[158,4],[159,4]]),tp=me(_e('<rect x="10" y="3" width="4" height="11"></rect><rect x="4" y="14" width="16" height="5"></rect><line x1="2" y1="12" x2="8" y2="12" stroke-dasharray="1.6 1.4"></line><line x1="16" y1="12" x2="22" y2="12" stroke-dasharray="1.6 1.4"></line>',1),oe[he],[[162,4],[162,47],[163,4],[163,69]]),np=me(_e('<line x1="5" y1="20" x2="5" y2="5"></line><line x1="12" y1="20" x2="12" y2="5"></line><line x1="19" y1="20" x2="19" y2="5"></line><line x1="4" y1="12.5" x2="20" y2="12.5" stroke-width="2.2"></line><line x1="4" y1="5" x2="20" y2="5" stroke-width="2.2"></line><line x1="2" y1="21.5" x2="22" y2="21.5" stroke-dasharray="2 1.6"></line>',1),oe[he],[[166,4],[166,41],[166,80],[167,4],[167,66],[168,4]]),ip=me(_e('<line x1="2" y1="8" x2="22" y2="8" stroke-width="2.2"></line><path d="M5 8 Q 12 15 19 8"></path><line x1="12" y1="8" x2="12" y2="20"></line><line x1="2" y1="8" x2="2" y2="20"></line><line x1="22" y1="8" x2="22" y2="20"></line><line x1="1" y1="21" x2="23" y2="21" stroke-dasharray="2 1.6"></line>',1),oe[he],[[171,4],[171,60],[171,90],[172,4],[172,41],[172,80]]),ap=me(_e('<rect x="4" y="6" width="4" height="14" rx="0.6"></rect><rect x="4" y="4" width="16" height="4" rx="0.6"></rect><line x1="6" y1="20" x2="6" y2="8" stroke-dasharray="1.6 1.4"></line>',1),oe[he],[[175,4],[176,4],[177,4]]),rp=me(_e('<rect x="3" y="4" width="18" height="16" rx="3" stroke-dasharray="2.4 1.8"></rect><circle cx="8.5" cy="9.5" r="1.8"></circle><circle cx="15.5" cy="9.5" r="1.8"></circle><circle cx="12" cy="15.5" r="1.8"></circle>',1),oe[he],[[180,4],[181,4],[182,4],[183,4]]),op=me(_e('<path d="M8.5 7L4 12l4.5 5M15.5 7L20 12l-4.5 5M13.5 5.5l-3 13"></path>'),oe[he],[[186,4]]),sp=me(_e('<circle cx="10.5" cy="10.5" r="6"></circle><path d="M15 15l5.5 5.5"></path>',1),oe[he],[[188,4],[189,4]]),lp=me(_e('<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"></path><circle cx="12" cy="12" r="2.8"></circle>',1),oe[he],[[192,4],[193,4]]),cp=me(_e('<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"></path><circle cx="12" cy="12" r="2.8"></circle><path d="M4 20L20 4"></path>',1),oe[he],[[196,4],[197,4],[198,4]]),fp=me(_e('<rect x="3.5" y="4.5" width="17" height="15" rx="1"></rect><path d="M3.5 9.5h17M3.5 14.5h17M9.5 4.5v15"></path>',1),oe[he],[[201,4],[202,4]]),dp=me(_e('<path d="M13.42 3.2l.28 2.2 1.9.79 1.75-1.36 1.82 1.82-1.36 1.75.79 1.9 2.2.28v2.58l-2.2.28-.79 1.9 1.36 1.75-1.82 1.82-1.75-1.36-1.9.79-.28 2.2h-2.58l-.28-2.2-1.9-.79-1.75 1.36-1.82-1.82 1.36-1.75-.79-1.9-2.2-.28v-2.58l2.2-.28.79-1.9-1.36-1.75 1.82-1.82 1.75 1.36 1.9-.79.28-2.2z"></path><circle cx="12" cy="12" r="3.2"></circle>',1),oe[he],[[216,4],[217,4]]),up=me(_e('<path d="M4.5 4.5h11.4L19.5 8.1v11.4h-15z"></path><path d="M8 4.5v5h7v-5"></path><rect x="7.5" y="13" width="9" height="6.5"></rect>',1),oe[he],[[220,4],[221,4],[222,4]]),hp=me(_e('<path d="M4 10h10a5 5 0 0 1 0 10H8"></path><path d="M7.5 6.5L4 10l3.5 3.5"></path>',1),oe[he],[[224,4],[225,4]]),pp=me(_e('<path d="M20 10H10a5 5 0 0 0 0 10h6"></path><path d="M16.5 6.5L20 10l-3.5 3.5"></path>',1),oe[he],[[227,4],[228,4]]),mp=me(_e('<circle cx="12" cy="12" r="8.5"></circle><path d="M6 18L18 6"></path>',1),oe[he],[[230,4],[231,4]]),_p=me(_e('<path d="M3 8h18" opacity="0.4"></path><path d="M3 8c4 0 5 9 9 9s5-9 9-9"></path>',1),oe[he],[[234,4],[235,4]]),gp=me(_e('<rect x="10.6" y="5" width="2.8" height="14" rx="0.4" fill="currentColor" stroke="none"></rect><path d="M8.4 12H2.6M17.6 12h3.8"></path><path d="M5 9.4L2.4 12 5 14.6M19 9.4L21.6 12 19 14.6"></path>',1),oe[he],[[252,4],[253,4],[254,4]]),vp=me(_e('<rect x="10.6" y="5" width="2.8" height="14" rx="0.4" fill="currentColor" stroke="none"></rect><path d="M7 17.5V6.5M17 6.5v11"></path><path d="M4.6 9L7 6.4 9.4 9M14.6 15L17 17.6 19.4 15"></path>',1),oe[he],[[256,4],[257,4],[258,4]]),Sp=me(_e('<rect x="10.6" y="5" width="2.8" height="14" rx="0.4" fill="currentColor" stroke="none"></rect><path d="M8.4 7.6a5 5 0 0 0 0 8.8"></path><path d="M15.6 7.6a5 5 0 0 1 0 8.8"></path><path d="M6.6 6.6l1.9 1L7.6 9.6M17.4 6.6l-1.9 1 .9 2"></path>',1),oe[he],[[260,4],[261,4],[262,4],[263,4]]),Ep=me(_e('<path d="M12 4v16" opacity="0.45"></path><path d="M5.5 9.5a7.5 4 0 1 0 13 0"></path><path d="M4.4 6.6l1.2 3.2 3.2-.9"></path>',1),oe[he],[[265,4],[266,4],[267,4]]),Mp=me(_e('<rect x="4" y="4" width="16" height="16" rx="1"></rect><path d="M7 17L17 7M11 17l6-6M7 13l6-6"></path>',1),oe[he],[[275,4],[276,4]]),xp=me(_e('<path d="M5.5 4.5h13M5.5 19.5h13"></path><path d="M12 4.5v15"></path><path d="M8.5 4.5v1.6h7V4.5M8.5 19.5v-1.6h7v1.6" opacity="0.5"></path>',1),oe[he],[[282,4],[283,4],[284,4]]),Tp=me(_e('<circle cx="6" cy="12" r="2.2"></circle><circle cx="18" cy="12" r="2.2"></circle><path d="M8.2 12h7.6"></path><path d="M10 9.4v5.2M14 9.4v5.2" opacity="0.55"></path>',1),oe[he],[[290,4],[291,4],[292,4],[293,4]]),bp=me(_e('<path d="M3.5 9.5L11 5.5l9.5 4.5-8 5z"></path><circle cx="3.5" cy="9.5" r="1.1" fill="currentColor" stroke="none"></circle><circle cx="11" cy="5.5" r="1.1" fill="currentColor" stroke="none"></circle><circle cx="20.5" cy="10" r="1.1" fill="currentColor" stroke="none"></circle><circle cx="12.5" cy="15" r="1.1" fill="currentColor" stroke="none"></circle>',1),oe[he],[[296,4],[297,4],[298,4],[299,4],[300,4]]),Ap=me(_e('<path d="M3 8V4.6a1.6 1.6 0 0 1 1.6-1.6H8"></path><path d="M16 3h3.4A1.6 1.6 0 0 1 21 4.6V8"></path><path d="M21 16v3.4a1.6 1.6 0 0 1-1.6 1.6H16"></path><path d="M8 21H4.6A1.6 1.6 0 0 1 3 19.4V16"></path><rect x="8.5" y="8.5" width="7" height="7" rx="0.6" opacity="0.5"></rect>',1),oe[he],[[307,4],[308,4],[309,4],[310,4],[311,4]]),Rp=me(_e('<rect x="3" y="9" width="18" height="6" rx="0.6"></rect><path d="M7 9v6" opacity="0.35"></path><path d="M11 9v6" opacity="0.6"></path><path d="M14.5 9v6" opacity="0.8"></path><path d="M17.5 9v6"></path>',1),oe[he],[[321,4],[322,4],[323,4],[324,4],[325,4]]),Cp=me(_e('<path d="M4 6.5h16M4 12h16M4 17.5h10"></path>'),oe[he],[[328,4]]),Pp=me(_e('<path d="M5 3.5h9l5 5v12H5z"></path><path d="M14 3.5v5h5"></path>',1),oe[he],[[330,4],[331,4]]),wp=me(_e('<path d="M4.5 14.5v4h15v-4"></path><path d="M12 15V4.5M7.5 9l4.5-4.5L16.5 9"></path>',1),oe[he],[[334,4],[335,4]]),Lp=me(_e('<path d="M5 3.5h9l5 5v12H5z"></path><path d="M14 3.5v5h5"></path><path d="M8.5 11.5h7M8.5 17.5h7M12 11.5v6"></path>',1),oe[he],[[338,4],[339,4],[340,4]]),Dp=me(_e('<path d="M5 3.5h9l5 5v12H5z"></path><path d="M14 3.5v5h5"></path><rect x="8" y="11" width="8" height="7" rx="0.5"></rect><circle cx="9.9" cy="12.9" r="0.75" fill="currentColor" stroke="none"></circle><circle cx="14.1" cy="12.9" r="0.75" fill="currentColor" stroke="none"></circle><circle cx="9.9" cy="16.1" r="0.75" fill="currentColor" stroke="none"></circle><circle cx="14.1" cy="16.1" r="0.75" fill="currentColor" stroke="none"></circle>',1),oe[he],[[342,4],[343,4],[344,4],[345,4],[346,4],[347,4],[348,4]]),Up=me(_e('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"></path>'),oe[he],[[351,4]]),yp=me(_e('<path d="M9 9h10v11H9zM15 9V4H5v11h4"></path>'),oe[he],[[353,4]]),Ip=me(_e('<path d="M9 5H6v15h12V5h-3M9 3h6v4H9zM9 12h6M9 16h4"></path>'),oe[he],[[355,4]]),Np=me(_e('<path d="M6 20V4M18 20V4" stroke-dasharray="2 2"></path><path d="M6 20c0-6 2-10 6-12M18 20c0-6-2-10-6-12"></path><path d="M3 20h18"></path>',1),oe[he],[[357,4],[358,4],[359,4]]),Op=me(_e('<path d="M3 12h18M3 4v16"></path><path d="M4 12c1.2-6 2.4-6 3.6 0s2.4 5 3.6 0 2.4-3.5 3.6 0 2.4 2 3.6 0"></path>',1),oe[he],[[361,4],[362,4]]),Fp=me(_e('<path d="M3 20h18M3 4v16"></path><path d="M4 18c4 0 6-1 7.5-11 .3-2 1.2-2 1.5 0C14.5 17 17 18 21 18"></path>',1),oe[he],[[364,4],[365,4]]),Bp=me(_e('<path d="M12 3v2M10 3h4M8 21h8"></path><path d="M12 5c-4 4-4 10 0 14"></path><path d="M12 5v14" stroke-dasharray="2 2"></path>',1),oe[he],[[367,4],[368,4],[369,4]]),Hp=me(_e('<path d="M8 21h8M10 3l4 3"></path><path d="M12 21l2-15"></path><path d="M12 21V6" stroke-dasharray="2 2"></path><path d="M14 6h5M17 4l2 2-2 2"></path>',1),oe[he],[[371,4],[372,4],[373,4],[374,4]]),Gp=me(_e('<path d="M3 20h18M3 4v16"></path><path d="M4 19c2-6 4-9 7-10s6-1 9-1"></path><circle cx="11" cy="9" r="1.2"></circle>',1),oe[he],[[376,4],[377,4],[378,4]]),Vp=me(_e('<path d="M3 9h18"></path><path d="M3 9l11 8 7-8"></path><path d="M3 9v3M21 9v3"></path>',1),oe[he],[[380,4],[381,4],[382,4]]),kp=me(_e('<path d="M3 13h18"></path><path d="M5 13V8h9v5M14 10h3l2 3"></path><circle cx="8" cy="16" r="1.6"></circle><circle cx="16" cy="16" r="1.6"></circle>',1),oe[he],[[384,4],[385,4],[386,4],[387,4]]),zp=me(_e('<path d="M12 4l9 16H3zM12 10v4.5M12 17.2v.3"></path>'),oe[he],[[389,4]]),Wp=me(_e('<path d="M6 6l12 12M18 6 6 18"></path>'),oe[he],[[391,4]]),Xp=me(_e('<path d="M5 4.5h11a2 2 0 0 1 2 2V20H7a2 2 0 0 1-2-2z"></path><path d="M5 18a2 2 0 0 1 2-2h11M9 8.5h5M9 11.5h5"></path>',1),oe[he],[[393,4],[394,4]]),Yp=me(_e('<path d="M4 4h12v4H4zM4 11h7v9H4zM14 11h6v4h-6zM14 18h6"></path>'),oe[he],[[396,4]]),Kp=me(_e('<path d="M4 5h16v11H10l-4 3.5V16H4z"></path><path d="M8 9h8M8 12h5"></path>',1),oe[he],[[398,4],[399,4]]),qp=me(_e('<svg class="icon svelte-7m8ukw" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><!></svg>'),oe[he],[[32,0]]);function oe(e,t){Ns(new.target),Os(t,!0,oe);let n=wa(t,"size",3,22),i=wa(t,"rotate",3,0);var o={...Fs()},r=qp(),l=zs(r);{var u=d=>{var v=Ah();pe(d,v)},T=d=>{var v=Rh();pe(d,v)},_=d=>{var v=Ch();pe(d,v)},I=d=>{var v=Ph();pe(d,v)},P=d=>{var v=wh();pe(d,v)},m=d=>{var v=Lh();pe(d,v)},x=d=>{var v=Dh();pe(d,v)},N=d=>{var v=Uh();pe(d,v)},W=d=>{var v=yh();pe(d,v)},h=d=>{var v=Ih();pe(d,v)},c=d=>{var v=Nh();pe(d,v)},U=d=>{var v=Oh();pe(d,v)},Y=d=>{var v=Fh();pe(d,v)},g=d=>{var v=Bh();pe(d,v)},b=d=>{var v=Hh();pe(d,v)},S=d=>{var v=Gh();pe(d,v)},O=d=>{var v=Vh();pe(d,v)},f=d=>{var v=kh();pe(d,v)},E=d=>{var v=zh();pe(d,v)},F=d=>{var v=Wh();pe(d,v)},H=d=>{var v=Xh();pe(d,v)},k=d=>{var v=Yh();pe(d,v)},j=d=>{var v=Kh();pe(d,v)},w=d=>{var v=qh();pe(d,v)},q=d=>{var v=Zh();pe(d,v)},$=d=>{var v=jh();pe(d,v)},Z=d=>{var v=Qh();pe(d,v)},ae=d=>{var v=Jh();pe(d,v)},Q=d=>{var v=$h();pe(d,v)},te=d=>{var v=ep();pe(d,v)},ne=d=>{var v=tp();pe(d,v)},Ue=d=>{var v=np();pe(d,v)},De=d=>{var v=ip();pe(d,v)},ft=d=>{var v=ap();pe(d,v)},Ye=d=>{var v=rp();pe(d,v)},Ke=d=>{var v=op();pe(d,v)},z=d=>{var v=sp();pe(d,v)},J=d=>{var v=lp();pe(d,v)},Re=d=>{var v=cp();pe(d,v)},Ne=d=>{var v=fp();pe(d,v)},Te=d=>{var v=dp();pe(d,v)},Ve=d=>{var v=up();pe(d,v)},ht=d=>{var v=hp();pe(d,v)},Be=d=>{var v=pp();pe(d,v)},ke=d=>{var v=mp();pe(d,v)},Je=d=>{var v=_p();pe(d,v)},He=d=>{var v=gp();pe(d,v)},it=d=>{var v=vp();pe(d,v)},mt=d=>{var v=Sp();pe(d,v)},Tt=d=>{var v=Ep();pe(d,v)},st=d=>{var v=Mp();pe(d,v)},ut=d=>{var v=xp();pe(d,v)},R=d=>{var v=Tp();pe(d,v)},Et=d=>{var v=bp();pe(d,v)},Xe=d=>{var v=Ap();pe(d,v)},p=d=>{var v=Rp();pe(d,v)},a=d=>{var v=Cp();pe(d,v)},C=d=>{var v=Pp();pe(d,v)},y=d=>{var v=wp();pe(d,v)},G=d=>{var v=Lp();pe(d,v)},ie=d=>{var v=Dp();pe(d,v)},se=d=>{var v=Up();pe(d,v)},V=d=>{var v=yp();pe(d,v)},K=d=>{var v=Ip();pe(d,v)},le=d=>{var v=Np();pe(d,v)},Ce=d=>{var v=Op();pe(d,v)},ge=d=>{var v=Fp();pe(d,v)},ce=d=>{var v=Bp();pe(d,v)},Pe=d=>{var v=Hp();pe(d,v)},Le=d=>{var v=Gp();pe(d,v)},Ie=d=>{var v=Vp();pe(d,v)},A=d=>{var v=kp();pe(d,v)},fe=d=>{var v=zp();pe(d,v)},X=d=>{var v=Wp();pe(d,v)},de=d=>{var v=Xp();pe(d,v)},Se=d=>{var v=Yp();pe(d,v)},ee=d=>{var v=Kp();pe(d,v)};Bs(()=>Hs(l,d=>{re(t.name,"viewCube")?d(u):re(t.name,"home")?d(T,1):re(t.name,"bars")?d(_,2):re(t.name,"panelLeft")?d(I,3):re(t.name,"panelRight")?d(P,4):re(t.name,"history")?d(m,5):re(t.name,"skipStart")?d(x,6):re(t.name,"skipEnd")?d(N,7):re(t.name,"stepBack")?d(W,8):re(t.name,"stepForward")?d(h,9):re(t.name,"file")?d(c,10):re(t.name,"move")?d(U,11):re(t.name,"select")?d(Y,12):re(t.name,"pan")?d(g,13):re(t.name,"moveNode")?d(b,14):re(t.name,"view2d")?d(S,15):re(t.name,"view3d")?d(O,16):re(t.name,"node")?d(f,17):re(t.name,"element")?d(E,18):re(t.name,"material")?d(F,19):re(t.name,"section")?d(H,20):re(t.name,"support")?d(k,21):re(t.name,"load")?d(j,22):re(t.name,"solve")?d(w,23):re(t.name,"advanced")?d(q,24):re(t.name,"grid")?d($,25):re(t.name,"transform")?d(Z,26):re(t.name,"lock")?d(ae,27):re(t.name,"unlock")?d(Q,28):re(t.name,"edit")?d(te,29):re(t.name,"foundation")?d(ne,30):re(t.name,"building")?d(Ue,31):re(t.name,"bridge")?d(De,32):re(t.name,"physical")?d(ft,33):re(t.name,"groups")?d(Ye,34):re(t.name,"code")?d(Ke,35):re(t.name,"search")?d(z,36):re(t.name,"eye")?d(J,37):re(t.name,"eye-off")?d(Re,38):re(t.name,"data")?d(Ne,39):re(t.name,"settings")?d(Te,40):re(t.name,"save")?d(Ve,41):re(t.name,"undo")?d(ht,42):re(t.name,"redo")?d(Be,43):re(t.name,"none")?d(ke,44):re(t.name,"deformed")?d(Je,45):re(t.name,"axial")?d(He,46):re(t.name,"shear")||re(t.name,"shearZ")||re(t.name,"shearY")?d(it,47):re(t.name,"moment")||re(t.name,"momentY")||re(t.name,"momentZ")?d(mt,48):re(t.name,"torsion")?d(Tt,49):re(t.name,"material")?d(st,50):re(t.name,"section")?d(ut,51):re(t.name,"constraint")?d(R,52):re(t.name,"shell")?d(Et,53):re(t.name,"fit")?d(Xe,54):re(t.name,"stress")?d(p,55):re(t.name,"examples")?d(a,56):re(t.name,"project")?d(C,57):re(t.name,"export")?d(y,58):re(t.name,"sheetSteel")?d(G,59):re(t.name,"sheetConcrete")?d(ie,60):re(t.name,"trash")?d(se,61):re(t.name,"copy")?d(V,62):re(t.name,"paste")?d(K,63):re(t.name,"modal")?d(le,64):re(t.name,"timeHistory")?d(Ce,65):re(t.name,"harmonic")?d(ge,66):re(t.name,"buckling")?d(ce,67):re(t.name,"secondOrder")?d(Pe,68):re(t.name,"pushover")?d(Le,69):re(t.name,"influence")?d(Ie,70):re(t.name,"moving")?d(A,71):re(t.name,"diagnostics")?d(fe,72):re(t.name,"close")?d(X,73):re(t.name,"book")?d(de,74):re(t.name,"template")?d(Se,75):re(t.name,"message")&&d(ee,76)}),"if",oe,46,2)}return Gs(()=>{La(r,"width",n()),La(r,"height",n()),Vs(r,i()?`transform: rotate(${i()}deg)`:void 0)}),pe(e,r),ks(o)}export{rm as A,Mn as B,Gn as C,fi as D,ir as E,em as F,sm as G,am as H,oe as I,Mm as J,xm as K,Vu as L,om as M,kr as N,Em as O,Jr as V,Qp as W,th as a,Tm as b,nh as c,im as d,$p as e,Jp as f,Sm as g,mm as h,pm as i,ju as j,fm as k,hm as l,Ci as m,vm as n,um as o,nm as p,cm as q,lm as r,Am as s,Ju as t,bm as u,$u as v,gm as w,_m as x,dm as y,tm as z};
