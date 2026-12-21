(function(){const e=document.createElement("link").relList;if(e&&e.supports&&e.supports("modulepreload"))return;for(const s of document.querySelectorAll('link[rel="modulepreload"]'))i(s);new MutationObserver(s=>{for(const o of s)if(o.type==="childList")for(const a of o.addedNodes)a.tagName==="LINK"&&a.rel==="modulepreload"&&i(a)}).observe(document,{childList:!0,subtree:!0});function t(s){const o={};return s.integrity&&(o.integrity=s.integrity),s.referrerPolicy&&(o.referrerPolicy=s.referrerPolicy),s.crossOrigin==="use-credentials"?o.credentials="include":s.crossOrigin==="anonymous"?o.credentials="omit":o.credentials="same-origin",o}function i(s){if(s.ep)return;s.ep=!0;const o=t(s);fetch(s.href,o)}})();/**
 * @license
 * Copyright 2019 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const N=globalThis,K=N.ShadowRoot&&(N.ShadyCSS===void 0||N.ShadyCSS.nativeShadow)&&"adoptedStyleSheets"in Document.prototype&&"replace"in CSSStyleSheet.prototype,G=Symbol(),Y=new WeakMap;let ce=class{constructor(e,t,i){if(this._$cssResult$=!0,i!==G)throw Error("CSSResult is not constructable. Use `unsafeCSS` or `css` instead.");this.cssText=e,this.t=t}get styleSheet(){let e=this.o;const t=this.t;if(K&&e===void 0){const i=t!==void 0&&t.length===1;i&&(e=Y.get(t)),e===void 0&&((this.o=e=new CSSStyleSheet).replaceSync(this.cssText),i&&Y.set(t,e))}return e}toString(){return this.cssText}};const ye=r=>new ce(typeof r=="string"?r:r+"",void 0,G),he=(r,...e)=>{const t=r.length===1?r[0]:e.reduce((i,s,o)=>i+(a=>{if(a._$cssResult$===!0)return a.cssText;if(typeof a=="number")return a;throw Error("Value passed to 'css' function must be a 'css' function result: "+a+". Use 'unsafeCSS' to pass non-literal values, but take care to ensure page security.")})(s)+r[o+1],r[0]);return new ce(t,r,G)},ve=(r,e)=>{if(K)r.adoptedStyleSheets=e.map(t=>t instanceof CSSStyleSheet?t:t.styleSheet);else for(const t of e){const i=document.createElement("style"),s=N.litNonce;s!==void 0&&i.setAttribute("nonce",s),i.textContent=t.cssText,r.appendChild(i)}},Q=K?r=>r:r=>r instanceof CSSStyleSheet?(e=>{let t="";for(const i of e.cssRules)t+=i.cssText;return ye(t)})(r):r;/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const{is:_e,defineProperty:we,getOwnPropertyDescriptor:Ae,getOwnPropertyNames:xe,getOwnPropertySymbols:Se,getPrototypeOf:Ee}=Object,_=globalThis,ee=_.trustedTypes,Ce=ee?ee.emptyScript:"",q=_.reactiveElementPolyfillSupport,R=(r,e)=>r,W={toAttribute(r,e){switch(e){case Boolean:r=r?Ce:null;break;case Object:case Array:r=r==null?r:JSON.stringify(r)}return r},fromAttribute(r,e){let t=r;switch(e){case Boolean:t=r!==null;break;case Number:t=r===null?null:Number(r);break;case Object:case Array:try{t=JSON.parse(r)}catch{t=null}}return t}},Z=(r,e)=>!_e(r,e),te={attribute:!0,type:String,converter:W,reflect:!1,useDefault:!1,hasChanged:Z};Symbol.metadata??(Symbol.metadata=Symbol("metadata")),_.litPropertyMetadata??(_.litPropertyMetadata=new WeakMap);let C=class extends HTMLElement{static addInitializer(e){this._$Ei(),(this.l??(this.l=[])).push(e)}static get observedAttributes(){return this.finalize(),this._$Eh&&[...this._$Eh.keys()]}static createProperty(e,t=te){if(t.state&&(t.attribute=!1),this._$Ei(),this.prototype.hasOwnProperty(e)&&((t=Object.create(t)).wrapped=!0),this.elementProperties.set(e,t),!t.noAccessor){const i=Symbol(),s=this.getPropertyDescriptor(e,i,t);s!==void 0&&we(this.prototype,e,s)}}static getPropertyDescriptor(e,t,i){const{get:s,set:o}=Ae(this.prototype,e)??{get(){return this[t]},set(a){this[t]=a}};return{get:s,set(a){const d=s==null?void 0:s.call(this);o==null||o.call(this,a),this.requestUpdate(e,d,i)},configurable:!0,enumerable:!0}}static getPropertyOptions(e){return this.elementProperties.get(e)??te}static _$Ei(){if(this.hasOwnProperty(R("elementProperties")))return;const e=Ee(this);e.finalize(),e.l!==void 0&&(this.l=[...e.l]),this.elementProperties=new Map(e.elementProperties)}static finalize(){if(this.hasOwnProperty(R("finalized")))return;if(this.finalized=!0,this._$Ei(),this.hasOwnProperty(R("properties"))){const t=this.properties,i=[...xe(t),...Se(t)];for(const s of i)this.createProperty(s,t[s])}const e=this[Symbol.metadata];if(e!==null){const t=litPropertyMetadata.get(e);if(t!==void 0)for(const[i,s]of t)this.elementProperties.set(i,s)}this._$Eh=new Map;for(const[t,i]of this.elementProperties){const s=this._$Eu(t,i);s!==void 0&&this._$Eh.set(s,t)}this.elementStyles=this.finalizeStyles(this.styles)}static finalizeStyles(e){const t=[];if(Array.isArray(e)){const i=new Set(e.flat(1/0).reverse());for(const s of i)t.unshift(Q(s))}else e!==void 0&&t.push(Q(e));return t}static _$Eu(e,t){const i=t.attribute;return i===!1?void 0:typeof i=="string"?i:typeof e=="string"?e.toLowerCase():void 0}constructor(){super(),this._$Ep=void 0,this.isUpdatePending=!1,this.hasUpdated=!1,this._$Em=null,this._$Ev()}_$Ev(){var e;this._$ES=new Promise(t=>this.enableUpdating=t),this._$AL=new Map,this._$E_(),this.requestUpdate(),(e=this.constructor.l)==null||e.forEach(t=>t(this))}addController(e){var t;(this._$EO??(this._$EO=new Set)).add(e),this.renderRoot!==void 0&&this.isConnected&&((t=e.hostConnected)==null||t.call(e))}removeController(e){var t;(t=this._$EO)==null||t.delete(e)}_$E_(){const e=new Map,t=this.constructor.elementProperties;for(const i of t.keys())this.hasOwnProperty(i)&&(e.set(i,this[i]),delete this[i]);e.size>0&&(this._$Ep=e)}createRenderRoot(){const e=this.shadowRoot??this.attachShadow(this.constructor.shadowRootOptions);return ve(e,this.constructor.elementStyles),e}connectedCallback(){var e;this.renderRoot??(this.renderRoot=this.createRenderRoot()),this.enableUpdating(!0),(e=this._$EO)==null||e.forEach(t=>{var i;return(i=t.hostConnected)==null?void 0:i.call(t)})}enableUpdating(e){}disconnectedCallback(){var e;(e=this._$EO)==null||e.forEach(t=>{var i;return(i=t.hostDisconnected)==null?void 0:i.call(t)})}attributeChangedCallback(e,t,i){this._$AK(e,i)}_$ET(e,t){var o;const i=this.constructor.elementProperties.get(e),s=this.constructor._$Eu(e,i);if(s!==void 0&&i.reflect===!0){const a=(((o=i.converter)==null?void 0:o.toAttribute)!==void 0?i.converter:W).toAttribute(t,i.type);this._$Em=e,a==null?this.removeAttribute(s):this.setAttribute(s,a),this._$Em=null}}_$AK(e,t){var o,a;const i=this.constructor,s=i._$Eh.get(e);if(s!==void 0&&this._$Em!==s){const d=i.getPropertyOptions(s),n=typeof d.converter=="function"?{fromAttribute:d.converter}:((o=d.converter)==null?void 0:o.fromAttribute)!==void 0?d.converter:W;this._$Em=s;const h=n.fromAttribute(t,d.type);this[s]=h??((a=this._$Ej)==null?void 0:a.get(s))??h,this._$Em=null}}requestUpdate(e,t,i,s=!1,o){var a;if(e!==void 0){const d=this.constructor;if(s===!1&&(o=this[e]),i??(i=d.getPropertyOptions(e)),!((i.hasChanged??Z)(o,t)||i.useDefault&&i.reflect&&o===((a=this._$Ej)==null?void 0:a.get(e))&&!this.hasAttribute(d._$Eu(e,i))))return;this.C(e,t,i)}this.isUpdatePending===!1&&(this._$ES=this._$EP())}C(e,t,{useDefault:i,reflect:s,wrapped:o},a){i&&!(this._$Ej??(this._$Ej=new Map)).has(e)&&(this._$Ej.set(e,a??t??this[e]),o!==!0||a!==void 0)||(this._$AL.has(e)||(this.hasUpdated||i||(t=void 0),this._$AL.set(e,t)),s===!0&&this._$Em!==e&&(this._$Eq??(this._$Eq=new Set)).add(e))}async _$EP(){this.isUpdatePending=!0;try{await this._$ES}catch(t){Promise.reject(t)}const e=this.scheduleUpdate();return e!=null&&await e,!this.isUpdatePending}scheduleUpdate(){return this.performUpdate()}performUpdate(){var i;if(!this.isUpdatePending)return;if(!this.hasUpdated){if(this.renderRoot??(this.renderRoot=this.createRenderRoot()),this._$Ep){for(const[o,a]of this._$Ep)this[o]=a;this._$Ep=void 0}const s=this.constructor.elementProperties;if(s.size>0)for(const[o,a]of s){const{wrapped:d}=a,n=this[o];d!==!0||this._$AL.has(o)||n===void 0||this.C(o,void 0,a,n)}}let e=!1;const t=this._$AL;try{e=this.shouldUpdate(t),e?(this.willUpdate(t),(i=this._$EO)==null||i.forEach(s=>{var o;return(o=s.hostUpdate)==null?void 0:o.call(s)}),this.update(t)):this._$EM()}catch(s){throw e=!1,this._$EM(),s}e&&this._$AE(t)}willUpdate(e){}_$AE(e){var t;(t=this._$EO)==null||t.forEach(i=>{var s;return(s=i.hostUpdated)==null?void 0:s.call(i)}),this.hasUpdated||(this.hasUpdated=!0,this.firstUpdated(e)),this.updated(e)}_$EM(){this._$AL=new Map,this.isUpdatePending=!1}get updateComplete(){return this.getUpdateComplete()}getUpdateComplete(){return this._$ES}shouldUpdate(e){return!0}update(e){this._$Eq&&(this._$Eq=this._$Eq.forEach(t=>this._$ET(t,this[t]))),this._$EM()}updated(e){}firstUpdated(e){}};C.elementStyles=[],C.shadowRootOptions={mode:"open"},C[R("elementProperties")]=new Map,C[R("finalized")]=new Map,q==null||q({ReactiveElement:C}),(_.reactiveElementVersions??(_.reactiveElementVersions=[])).push("2.1.2");/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const I=globalThis,se=r=>r,j=I.trustedTypes,ie=j?j.createPolicy("lit-html",{createHTML:r=>r}):void 0,pe="$lit$",v=`lit$${Math.random().toFixed(9).slice(2)}$`,ue="?"+v,Pe=`<${ue}>`,S=document,D=()=>S.createComment(""),H=r=>r===null||typeof r!="object"&&typeof r!="function",X=Array.isArray,Te=r=>X(r)||typeof(r==null?void 0:r[Symbol.iterator])=="function",V=`[ 	
\f\r]`,O=/<(?:(!--|\/[^a-zA-Z])|(\/?[a-zA-Z][^>\s]*)|(\/?$))/g,re=/-->/g,oe=/>/g,w=RegExp(`>|${V}(?:([^\\s"'>=/]+)(${V}*=${V}*(?:[^ 	
\f\r"'\`<>=]|("|')|))|$)`,"g"),ae=/'/g,ne=/"/g,fe=/^(?:script|style|textarea|title)$/i,ke=r=>(e,...t)=>({_$litType$:r,strings:e,values:t}),c=ke(1),T=Symbol.for("lit-noChange"),p=Symbol.for("lit-nothing"),de=new WeakMap,A=S.createTreeWalker(S,129);function me(r,e){if(!X(r)||!r.hasOwnProperty("raw"))throw Error("invalid template strings array");return ie!==void 0?ie.createHTML(e):e}const Oe=(r,e)=>{const t=r.length-1,i=[];let s,o=e===2?"<svg>":e===3?"<math>":"",a=O;for(let d=0;d<t;d++){const n=r[d];let h,u,l=-1,$=0;for(;$<n.length&&(a.lastIndex=$,u=a.exec(n),u!==null);)$=a.lastIndex,a===O?u[1]==="!--"?a=re:u[1]!==void 0?a=oe:u[2]!==void 0?(fe.test(u[2])&&(s=RegExp("</"+u[2],"g")),a=w):u[3]!==void 0&&(a=w):a===w?u[0]===">"?(a=s??O,l=-1):u[1]===void 0?l=-2:(l=a.lastIndex-u[2].length,h=u[1],a=u[3]===void 0?w:u[3]==='"'?ne:ae):a===ne||a===ae?a=w:a===re||a===oe?a=O:(a=w,s=void 0);const y=a===w&&r[d+1].startsWith("/>")?" ":"";o+=a===O?n+Pe:l>=0?(i.push(h),n.slice(0,l)+pe+n.slice(l)+v+y):n+v+(l===-2?d:y)}return[me(r,o+(r[t]||"<?>")+(e===2?"</svg>":e===3?"</math>":"")),i]};class M{constructor({strings:e,_$litType$:t},i){let s;this.parts=[];let o=0,a=0;const d=e.length-1,n=this.parts,[h,u]=Oe(e,t);if(this.el=M.createElement(h,i),A.currentNode=this.el.content,t===2||t===3){const l=this.el.content.firstChild;l.replaceWith(...l.childNodes)}for(;(s=A.nextNode())!==null&&n.length<d;){if(s.nodeType===1){if(s.hasAttributes())for(const l of s.getAttributeNames())if(l.endsWith(pe)){const $=u[a++],y=s.getAttribute(l).split(v),z=/([.?@])?(.*)/.exec($);n.push({type:1,index:o,name:z[2],strings:y,ctor:z[1]==="."?Ie:z[1]==="?"?De:z[1]==="@"?He:B}),s.removeAttribute(l)}else l.startsWith(v)&&(n.push({type:6,index:o}),s.removeAttribute(l));if(fe.test(s.tagName)){const l=s.textContent.split(v),$=l.length-1;if($>0){s.textContent=j?j.emptyScript:"";for(let y=0;y<$;y++)s.append(l[y],D()),A.nextNode(),n.push({type:2,index:++o});s.append(l[$],D())}}}else if(s.nodeType===8)if(s.data===ue)n.push({type:2,index:o});else{let l=-1;for(;(l=s.data.indexOf(v,l+1))!==-1;)n.push({type:7,index:o}),l+=v.length-1}o++}}static createElement(e,t){const i=S.createElement("template");return i.innerHTML=e,i}}function k(r,e,t=r,i){var a,d;if(e===T)return e;let s=i!==void 0?(a=t._$Co)==null?void 0:a[i]:t._$Cl;const o=H(e)?void 0:e._$litDirective$;return(s==null?void 0:s.constructor)!==o&&((d=s==null?void 0:s._$AO)==null||d.call(s,!1),o===void 0?s=void 0:(s=new o(r),s._$AT(r,t,i)),i!==void 0?(t._$Co??(t._$Co=[]))[i]=s:t._$Cl=s),s!==void 0&&(e=k(r,s._$AS(r,e.values),s,i)),e}class Re{constructor(e,t){this._$AV=[],this._$AN=void 0,this._$AD=e,this._$AM=t}get parentNode(){return this._$AM.parentNode}get _$AU(){return this._$AM._$AU}u(e){const{el:{content:t},parts:i}=this._$AD,s=((e==null?void 0:e.creationScope)??S).importNode(t,!0);A.currentNode=s;let o=A.nextNode(),a=0,d=0,n=i[0];for(;n!==void 0;){if(a===n.index){let h;n.type===2?h=new U(o,o.nextSibling,this,e):n.type===1?h=new n.ctor(o,n.name,n.strings,this,e):n.type===6&&(h=new Me(o,this,e)),this._$AV.push(h),n=i[++d]}a!==(n==null?void 0:n.index)&&(o=A.nextNode(),a++)}return A.currentNode=S,s}p(e){let t=0;for(const i of this._$AV)i!==void 0&&(i.strings!==void 0?(i._$AI(e,i,t),t+=i.strings.length-2):i._$AI(e[t])),t++}}class U{get _$AU(){var e;return((e=this._$AM)==null?void 0:e._$AU)??this._$Cv}constructor(e,t,i,s){this.type=2,this._$AH=p,this._$AN=void 0,this._$AA=e,this._$AB=t,this._$AM=i,this.options=s,this._$Cv=(s==null?void 0:s.isConnected)??!0}get parentNode(){let e=this._$AA.parentNode;const t=this._$AM;return t!==void 0&&(e==null?void 0:e.nodeType)===11&&(e=t.parentNode),e}get startNode(){return this._$AA}get endNode(){return this._$AB}_$AI(e,t=this){e=k(this,e,t),H(e)?e===p||e==null||e===""?(this._$AH!==p&&this._$AR(),this._$AH=p):e!==this._$AH&&e!==T&&this._(e):e._$litType$!==void 0?this.$(e):e.nodeType!==void 0?this.T(e):Te(e)?this.k(e):this._(e)}O(e){return this._$AA.parentNode.insertBefore(e,this._$AB)}T(e){this._$AH!==e&&(this._$AR(),this._$AH=this.O(e))}_(e){this._$AH!==p&&H(this._$AH)?this._$AA.nextSibling.data=e:this.T(S.createTextNode(e)),this._$AH=e}$(e){var o;const{values:t,_$litType$:i}=e,s=typeof i=="number"?this._$AC(e):(i.el===void 0&&(i.el=M.createElement(me(i.h,i.h[0]),this.options)),i);if(((o=this._$AH)==null?void 0:o._$AD)===s)this._$AH.p(t);else{const a=new Re(s,this),d=a.u(this.options);a.p(t),this.T(d),this._$AH=a}}_$AC(e){let t=de.get(e.strings);return t===void 0&&de.set(e.strings,t=new M(e)),t}k(e){X(this._$AH)||(this._$AH=[],this._$AR());const t=this._$AH;let i,s=0;for(const o of e)s===t.length?t.push(i=new U(this.O(D()),this.O(D()),this,this.options)):i=t[s],i._$AI(o),s++;s<t.length&&(this._$AR(i&&i._$AB.nextSibling,s),t.length=s)}_$AR(e=this._$AA.nextSibling,t){var i;for((i=this._$AP)==null?void 0:i.call(this,!1,!0,t);e!==this._$AB;){const s=se(e).nextSibling;se(e).remove(),e=s}}setConnected(e){var t;this._$AM===void 0&&(this._$Cv=e,(t=this._$AP)==null||t.call(this,e))}}class B{get tagName(){return this.element.tagName}get _$AU(){return this._$AM._$AU}constructor(e,t,i,s,o){this.type=1,this._$AH=p,this._$AN=void 0,this.element=e,this.name=t,this._$AM=s,this.options=o,i.length>2||i[0]!==""||i[1]!==""?(this._$AH=Array(i.length-1).fill(new String),this.strings=i):this._$AH=p}_$AI(e,t=this,i,s){const o=this.strings;let a=!1;if(o===void 0)e=k(this,e,t,0),a=!H(e)||e!==this._$AH&&e!==T,a&&(this._$AH=e);else{const d=e;let n,h;for(e=o[0],n=0;n<o.length-1;n++)h=k(this,d[i+n],t,n),h===T&&(h=this._$AH[n]),a||(a=!H(h)||h!==this._$AH[n]),h===p?e=p:e!==p&&(e+=(h??"")+o[n+1]),this._$AH[n]=h}a&&!s&&this.j(e)}j(e){e===p?this.element.removeAttribute(this.name):this.element.setAttribute(this.name,e??"")}}class Ie extends B{constructor(){super(...arguments),this.type=3}j(e){this.element[this.name]=e===p?void 0:e}}class De extends B{constructor(){super(...arguments),this.type=4}j(e){this.element.toggleAttribute(this.name,!!e&&e!==p)}}class He extends B{constructor(e,t,i,s,o){super(e,t,i,s,o),this.type=5}_$AI(e,t=this){if((e=k(this,e,t,0)??p)===T)return;const i=this._$AH,s=e===p&&i!==p||e.capture!==i.capture||e.once!==i.once||e.passive!==i.passive,o=e!==p&&(i===p||s);s&&this.element.removeEventListener(this.name,this,i),o&&this.element.addEventListener(this.name,this,e),this._$AH=e}handleEvent(e){var t;typeof this._$AH=="function"?this._$AH.call(((t=this.options)==null?void 0:t.host)??this.element,e):this._$AH.handleEvent(e)}}class Me{constructor(e,t,i){this.element=e,this.type=6,this._$AN=void 0,this._$AM=t,this.options=i}get _$AU(){return this._$AM._$AU}_$AI(e){k(this,e)}}const F=I.litHtmlPolyfillSupport;F==null||F(M,U),(I.litHtmlVersions??(I.litHtmlVersions=[])).push("3.3.3");const Ue=(r,e,t)=>{const i=(t==null?void 0:t.renderBefore)??e;let s=i._$litPart$;if(s===void 0){const o=(t==null?void 0:t.renderBefore)??null;i._$litPart$=s=new U(e.insertBefore(D(),o),o,void 0,t??{})}return s._$AI(r),s};/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const x=globalThis;class P extends C{constructor(){super(...arguments),this.renderOptions={host:this},this._$Do=void 0}createRenderRoot(){var t;const e=super.createRenderRoot();return(t=this.renderOptions).renderBefore??(t.renderBefore=e.firstChild),e}update(e){const t=this.render();this.hasUpdated||(this.renderOptions.isConnected=this.isConnected),super.update(e),this._$Do=Ue(t,this.renderRoot,this.renderOptions)}connectedCallback(){var e;super.connectedCallback(),(e=this._$Do)==null||e.setConnected(!0)}disconnectedCallback(){var e;super.disconnectedCallback(),(e=this._$Do)==null||e.setConnected(!1)}render(){return T}}var le;P._$litElement$=!0,P.finalized=!0,(le=x.litElementHydrateSupport)==null||le.call(x,{LitElement:P});const J=x.litElementPolyfillSupport;J==null||J({LitElement:P});(x.litElementVersions??(x.litElementVersions=[])).push("4.2.2");/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const ge=r=>(e,t)=>{t!==void 0?t.addInitializer(()=>{customElements.define(r,e)}):customElements.define(r,e)};/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const Le={attribute:!0,type:String,converter:W,reflect:!1,hasChanged:Z},ze=(r=Le,e,t)=>{const{kind:i,metadata:s}=t;let o=globalThis.litPropertyMetadata.get(s);if(o===void 0&&globalThis.litPropertyMetadata.set(s,o=new Map),i==="setter"&&((r=Object.create(r)).wrapped=!0),o.set(t.name,r),i==="accessor"){const{name:a}=t;return{set(d){const n=e.get.call(this);e.set.call(this,d),this.requestUpdate(a,n,r,!0,d)},init(d){return d!==void 0&&this.C(a,void 0,r,d),d}}}if(i==="setter"){const{name:a}=t;return function(d){const n=this[a];e.call(this,d),this.requestUpdate(a,n,r,!0,d)}}throw Error("Unsupported decorator location: "+i)};function Ne(r){return(e,t)=>typeof t=="object"?ze(r,e,t):((i,s,o)=>{const a=s.hasOwnProperty(o);return s.constructor.createProperty(o,i),a?Object.getOwnPropertyDescriptor(s,o):void 0})(r,e,t)}/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */function f(r){return Ne({...r,state:!0,attribute:!1})}var We=Object.defineProperty,je=Object.getOwnPropertyDescriptor,L=(r,e,t,i)=>{for(var s=i>1?void 0:i?je(e,t):e,o=r.length-1,a;o>=0;o--)(a=r[o])&&(s=(i?a(e,t,s):a(s))||s);return i&&s&&We(e,t,s),s};const be="saitl_dev_access_email",Be=[{email:"pete@datafundamentals.io",label:"pete@datafundamentals.io (Whitelisted)"},{email:"sahar.ayazian@gmail.com",label:"sahar.ayazian@gmail.com (Whitelisted)"},{email:"intruder@example.com",label:"intruder@example.com (Not Whitelisted — Test 403)"}];function $e(){return window.localStorage.getItem(be)||"pete@datafundamentals.io"}async function b(r,e={}){const t=new Headers(e.headers);return t.set("X-Dev-Access-Email",$e()),e.body&&!t.has("content-type")&&t.set("content-type","application/json"),fetch(r,{...e,headers:t})}let E=class extends P{constructor(){super(...arguments),this.activeEmail=$e(),this.status="checking",this.mode="local-simulated",this.errorDetail=""}connectedCallback(){super.connectedCallback(),this.verifyAccess()}async verifyAccess(){var r;this.status="checking";try{const e=await b("/api/me");if(e.status===200){const t=await e.json();this.mode=((r=t.identity)==null?void 0:r.mode)||"local-simulated",this.status="authorized",this.dispatchEvent(new CustomEvent("saitl-auth-changed",{detail:{email:this.activeEmail,allowed:!0},bubbles:!0,composed:!0}))}else if(e.status===403){const t=await e.json().catch(()=>({}));this.errorDetail=t.error||"User is not on the SAITL Companion App whitelist.",this.status="forbidden"}else this.errorDetail=`Unexpected status HTTP ${e.status}`,this.status="offline"}catch{this.errorDetail="Could not reach /api/me on local Cloudflare Worker (port 8788).",this.status="offline"}}onIdentityChange(r){const e=r.target.value;window.localStorage.setItem(be,e),this.activeEmail=e,this.verifyAccess()}render(){return c`
      <header>
        <div class="brand">
          <strong>SAITL Companion App</strong>
          <span class="pill">Hello World · Always Beta</span>
          ${this.status==="authorized"?c`<span class="pill ok">Whitelist Verified (${this.mode})</span>`:this.status==="forbidden"?c`<span class="pill err">403 Denied</span>`:""}
        </div>
        <div class="auth-controls">
          <label for="dev-identity">Simulated CF Access:</label>
          <select id="dev-identity" .value=${this.activeEmail} @change=${this.onIdentityChange}>
            ${Be.map(r=>c`<option value=${r.email} ?selected=${r.email===this.activeEmail}>${r.label}</option>`)}
          </select>
        </div>
      </header>

      ${this.status==="authorized"?c`<slot></slot>`:this.status==="forbidden"?c`
              <div class="blocked">
                <h2>403 Forbidden — Whitelist Access Denied</h2>
                <p><strong>${this.activeEmail}</strong> is not authorized to access this SAITL Companion App.</p>
                <p>${this.errorDetail}</p>
                <p>Switch back to an approved user above to resume, or add the user to <code>ALLOWED_USERS</code> in <code>services/managed-api/wrangler.jsonc</code>.</p>
              </div>
            `:this.status==="offline"?c`
                <div class="api-down">
                  <h2>Managed Services Worker Not Running</h2>
                  <p>${this.errorDetail}</p>
                  <p>Start the local Cloudflare Worker + D1 API with: <code>pnpm dev:api</code></p>
                </div>
              `:c`<p style="padding:2rem;color:#64748b;">Checking Cloudflare Access whitelist…</p>`}
    `}};E.styles=he`
    :host {
      display: block;
      min-height: 100vh;
    }
    header {
      background: #0f172a;
      color: #f8fafc;
      padding: 0.75rem 1.25rem;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      border-bottom: 2px solid #1e293b;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 0.6rem;
    }
    .brand strong {
      font-size: 1rem;
      letter-spacing: 0.01em;
    }
    .pill {
      font-size: 0.72rem;
      font-weight: 600;
      padding: 0.15rem 0.5rem;
      border-radius: 999px;
      background: #fef3c7;
      color: #92400e;
    }
    .pill.ok {
      background: #dcfce7;
      color: #166534;
    }
    .pill.err {
      background: #fee2e2;
      color: #991b1b;
    }
    .auth-controls {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-size: 0.82rem;
    }
    select {
      background: #1e293b;
      color: #f8fafc;
      border: 1px solid #334155;
      border-radius: 6px;
      padding: 0.35rem 0.55rem;
      font-size: 0.82rem;
    }
    .blocked {
      max-width: 560px;
      margin: 4rem auto;
      background: #ffffff;
      border: 1px solid #fecaca;
      border-left: 4px solid #dc2626;
      border-radius: 10px;
      padding: 1.5rem;
      box-shadow: 0 2px 10px rgba(15, 23, 42, 0.05);
    }
    .blocked h2 {
      margin: 0 0 0.5rem;
      color: #991b1b;
      font-size: 1.15rem;
    }
    .blocked p {
      margin: 0.35rem 0;
      color: #475569;
      font-size: 0.92rem;
    }
    .api-down {
      max-width: 600px;
      margin: 3rem auto;
      background: #fffbeb;
      border: 1px solid #fde68a;
      border-left: 4px solid #d97706;
      border-radius: 10px;
      padding: 1.5rem;
    }
    code {
      background: #f1f5f9;
      padding: 0.15rem 0.35rem;
      border-radius: 4px;
      font-size: 0.85rem;
    }
  `;L([f()],E.prototype,"activeEmail",2);L([f()],E.prototype,"status",2);L([f()],E.prototype,"mode",2);L([f()],E.prototype,"errorDetail",2);E=L([ge("saitl-auth-wrapper")],E);var qe=Object.defineProperty,Ve=Object.getOwnPropertyDescriptor,g=(r,e,t,i)=>{for(var s=i>1?void 0:i?Ve(e,t):e,o=r.length-1,a;o>=0;o--)(a=r[o])&&(s=(i?a(e,t,s):a(s))||s);return i&&s&&qe(e,t,s),s};let m=class extends P{constructor(){super(...arguments),this.records=[],this.intents=[],this.cycles=[],this.newRecordTitle="",this.newRecordPayload="",this.newIntentText="",this.coachPrompt=null,this.editedWhat="",this.busy=!1,this.toast="",this.handleAuthChanged=()=>{this.refreshAll()}}connectedCallback(){super.connectedCallback(),window.addEventListener("saitl-auth-changed",this.handleAuthChanged),this.refreshAll()}disconnectedCallback(){window.removeEventListener("saitl-auth-changed",this.handleAuthChanged),super.disconnectedCallback()}showToast(r){this.toast=r,window.setTimeout(()=>{this.toast===r&&(this.toast="")},4e3)}async refreshAll(){this.busy=!0;try{const[r,e,t]=await Promise.all([b("/api/records"),b("/api/intent-inbox"),b("/api/cycles")]);r.ok&&(this.records=(await r.json()).records||[]),e.ok&&(this.intents=(await e.json()).intents||[]),t.ok&&(this.cycles=(await t.json()).cycles||[])}finally{this.busy=!1}}async createRecord(r){if(r.preventDefault(),!this.newRecordTitle.trim()||!this.newRecordPayload.trim())return;(await b("/api/records",{method:"POST",body:JSON.stringify({title:this.newRecordTitle,payload:this.newRecordPayload,source:"hitl"})})).ok&&(this.newRecordTitle="",this.newRecordPayload="",this.showToast("Saved HITL record to D1 Managed Services."),await this.refreshAll())}async toggleReviewed(r){const e=r.status==="reviewed"?"active":"reviewed";(await b(`/api/records/${r.id}`,{method:"PATCH",body:JSON.stringify({status:e})})).ok&&await this.refreshAll()}async deleteRecord(r){(await b(`/api/records/${r}`,{method:"DELETE"})).ok&&(this.showToast(`Deleted record #${r}.`),await this.refreshAll())}async submitIntent(r){if(r.preventDefault(),!this.newIntentText.trim())return;const e=await b("/api/intent-inbox",{method:"POST",body:JSON.stringify({raw_text:this.newIntentText})});if(!e.ok)return;const t=await e.json();if(t.needs_confirmation){this.coachPrompt={rawText:this.newIntentText,suggestedWhat:t.suggestedWhat,coachingMessage:t.coachingMessage,matchedSignals:t.matchedSignals||[]},this.editedWhat=t.suggestedWhat;return}this.newIntentText="",this.coachPrompt=null,this.showToast("Intent queued for the Supervising Agent."),await this.refreshAll()}async confirmCoachedIntent(){if(!this.coachPrompt||!this.editedWhat.trim())return;(await b("/api/intent-inbox",{method:"POST",body:JSON.stringify({raw_text:this.coachPrompt.rawText,confirmed_what:this.editedWhat.trim(),confirmed:!0})})).ok&&(this.newIntentText="",this.coachPrompt=null,this.editedWhat="",this.showToast("Confirmed intent saved to the Supervising Agent’s inbox."),await this.refreshAll())}async resolveEscalation(r){(await b(`/api/cycles/${r}/resolve`,{method:"POST"})).ok&&(this.showToast("Resource-Gap Escalation marked resolved."),await this.refreshAll())}render(){const r=this.cycles.filter(e=>e.status==="resource-gap"&&!e.resolved);return c`
      <div class="toolbar">
        <p>
          <strong>dF Corporate Standard Companion App</strong> (Lit 3 · Same-Origin <code>/api</code> · Local Cloudflare D1).
          Shared domain state lives strictly in Managed Services, never in a Durable Object.
        </p>
        <div class="actions">
          ${this.toast?c`<span class="toast">${this.toast}</span>`:""}
          <button @click=${()=>this.refreshAll()} ?disabled=${this.busy}>
            ${this.busy?"Refreshing…":"Refresh D1 State"}
          </button>
        </div>
      </div>

      ${r.map(e=>c`
          <div class="escalation">
            <div>
              <strong>Resource-Gap Escalation ("I can't do that, Dave") · Cycle ${e.correlation_key}</strong>
              <p>${e.missing_resource||e.summary}</p>
            </div>
            <button class="warn" @click=${()=>this.resolveEscalation(e.id)}>
              Mark Resource Supplied
            </button>
          </div>
        `)}

      <div class="grid">
        <div>
          <section class="card">
            <h2>SAITL Managed Services (D1 Records CRUD)</h2>
            <p class="subtitle">
              Outputs written by headless <code>SAITL Sub-Agents</code> plus HITL seed inputs.
              Run <code>pnpm cycle:run</code> in SAITL Desktop to watch a new sub-agent record appear here.
            </p>

            <form @submit=${this.createRecord}>
              <input
                type="text"
                placeholder="Add HITL record title (e.g., Seed input or manual topic)…"
                .value=${this.newRecordTitle}
                @input=${e=>this.newRecordTitle=e.target.value}
              />
              <input
                type="text"
                placeholder="Payload / description…"
                .value=${this.newRecordPayload}
                @input=${e=>this.newRecordPayload=e.target.value}
              />
              <button class="primary" type="submit">Add HITL Record to D1</button>
            </form>

            <div class="record-list" style="margin-top:0.9rem;">
              ${this.records.length===0?c`<div class="empty">No records in D1 yet. Run <code>pnpm cycle:run</code> or add one above.</div>`:this.records.map(e=>c`
                      <div class="item">
                        <div class="item-head">
                          <strong>#${e.id} · ${e.title}</strong>
                          <div class="actions">
                            <span class="badge ${e.source.startsWith("sub-agent")?"agent":""}">${e.source}</span>
                            <span class="badge ${e.status==="reviewed"?"passed":""}">${e.status}</span>
                          </div>
                        </div>
                        <pre>${e.payload}</pre>
                        <div class="meta">
                          Created by ${e.created_by} · ${e.created_at}
                          ${e.correlation_key?c`<br />Cycle Correlation Key: <code>${e.correlation_key}</code>`:""}
                        </div>
                        <div class="actions" style="margin-top:0.5rem;">
                          <button @click=${()=>this.toggleReviewed(e)}>
                            ${e.status==="reviewed"?"Mark Active":"Mark HITL Reviewed"}
                          </button>
                          <button class="danger" @click=${()=>this.deleteRecord(e.id)}>Delete</button>
                        </div>
                      </div>
                    `)}
            </div>
          </section>
        </div>

        <div>
          <section class="card">
            <h2>[FIX THE SYSTEM HERE] Intent Ingress</h2>
            <p class="subtitle">
              Submit declarative <strong>What</strong> (Intent) changes to the Supervising Agent.
              Try typing an imperative <em>How-to</em> (e.g., <em>"Add a button to change the SQL query"</em>) to see the <strong>Intent Coach</strong> kick it back.
            </p>

            <form @submit=${this.submitIntent}>
              <textarea
                placeholder="Describe what outcome you want SAITL to achieve (or test typing a How-to instruction)…"
                .value=${this.newIntentText}
                @input=${e=>this.newIntentText=e.target.value}
              ></textarea>
              <button class="primary" type="submit">Send intent to the Supervising Agent</button>
            </form>

            ${this.coachPrompt?c`
                  <div class="coach-box">
                    <h3>Intent Coach (What-Not-How Guard)</h3>
                    <p>${this.coachPrompt.coachingMessage}</p>
                    <label style="display:block;font-size:0.78rem;font-weight:600;margin-bottom:0.25rem;">
                      Confirm or refine your declarative Intent ("What"):
                    </label>
                    <textarea
                      .value=${this.editedWhat}
                      @input=${e=>this.editedWhat=e.target.value}
                    ></textarea>
                    <div class="actions">
                      <button class="primary" @click=${()=>this.confirmCoachedIntent()}>
                        Confirm Declarative Intent
                      </button>
                      <button @click=${()=>this.coachPrompt=null}>Cancel</button>
                    </div>
                  </div>
                `:""}

            <div class="intent-list" style="margin-top:0.9rem;">
              ${this.intents.length===0?c`<div class="empty">No Companion App intent submissions yet (0% Hello World baseline active).</div>`:this.intents.map(e=>c`
                      <div class="item">
                        <div class="item-head">
                          <strong>Intent #${e.id}</strong>
                          <div class="actions">
                            ${e.coached?c`<span class="badge coached">Coached: How→What</span>`:""}
                            <span class="badge">${e.status}</span>
                          </div>
                        </div>
                        <div style="font-size:0.86rem;"><strong>What:</strong> ${e.confirmed_what}</div>
                        ${e.coached?c`<div class="meta">Original input: "${e.raw_text}"</div>`:""}
                        <div class="meta">By ${e.submitted_by} · ${e.created_at}</div>
                      </div>
                    `)}
            </div>
          </section>

          <section class="card">
            <h2>Supervising Agent &amp; Sub-Agent Cycle Telemetry</h2>
            <p class="subtitle">
              Correlated runs from <code>SAITL Desktop</code> (persisted locally in <code>supervising-agent/cycles/</code> and mirrored here).
            </p>
            <div class="cycle-list">
              ${this.cycles.length===0?c`<div class="empty">No cycles recorded yet. Run <code>pnpm test:golden</code> to run the Golden Suite.</div>`:this.cycles.map(e=>c`
                      <div class="item">
                        <div class="item-head">
                          <strong><code>${e.correlation_key}</code></strong>
                          <div class="actions">
                            <span class="badge ${e.mode==="saitl-cfos"?"cfos":"desktop"}">
                              ${e.mode==="saitl-cfos"?"CFOS DO":"DESKTOP"}
                            </span>
                            <span class="badge ${e.status}">${e.status.toUpperCase()}</span>
                          </div>
                        </div>
                        <div style="font-size:0.84rem;">${e.summary}</div>
                        <div class="meta">
                          Mode: ${e.mode} · Rollback anchor: <code>${e.git_commit||"n/a"}</code> · ${e.created_at}
                        </div>
                        ${e.sub_agent_telemetry?c`<details style="margin-top:0.4rem;">
                              <summary style="cursor:pointer;font-size:0.78rem;color:#1d4ed8;">
                                View Sub-Agent Cycle Telemetry Return
                              </summary>
                              <pre>${e.sub_agent_telemetry}</pre>
                            </details>`:""}
                      </div>
                    `)}
            </div>
          </section>
        </div>
      </div>
    `}};m.styles=he`
    :host {
      display: block;
      max-width: 1200px;
      margin: 0 auto;
      padding: 1.25rem;
    }
    .toolbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 1rem;
      gap: 1rem;
      flex-wrap: wrap;
    }
    .toolbar p {
      margin: 0;
      color: var(--muted, #5c667a);
      font-size: 0.88rem;
    }
    .grid {
      display: grid;
      grid-template-columns: 1.25fr 1fr;
      gap: 1.25rem;
      align-items: start;
    }
    @media (max-width: 900px) {
      .grid {
        grid-template-columns: 1fr;
      }
    }
    .card {
      background: var(--surface, #ffffff);
      border: 1px solid var(--border, #dfe3ea);
      border-radius: 10px;
      padding: 1.1rem;
      box-shadow: 0 1px 4px rgba(15, 23, 42, 0.04);
      margin-bottom: 1.25rem;
    }
    h2 {
      margin: 0 0 0.25rem;
      font-size: 1.05rem;
    }
    .subtitle {
      margin: 0 0 0.9rem;
      font-size: 0.82rem;
      color: var(--muted, #5c667a);
    }
    .escalation {
      background: #fffbeb;
      border: 1px solid #fcd34d;
      border-left: 4px solid #d97706;
      border-radius: 10px;
      padding: 0.9rem 1.1rem;
      margin-bottom: 1.25rem;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 1rem;
      flex-wrap: wrap;
    }
    .escalation strong {
      color: #92400e;
    }
    .escalation p {
      margin: 0.2rem 0 0;
      font-size: 0.86rem;
      color: #78350f;
    }
    button {
      cursor: pointer;
      border-radius: 6px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #0f172a;
      padding: 0.4rem 0.75rem;
      font-size: 0.82rem;
      font-weight: 600;
    }
    button.primary {
      background: #1d4ed8;
      border-color: #1d4ed8;
      color: #ffffff;
    }
    button.warn {
      background: #d97706;
      border-color: #d97706;
      color: #ffffff;
    }
    button.danger {
      color: #b91c1c;
      border-color: #fecaca;
    }
    button:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
    input,
    textarea {
      width: 100%;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 0.5rem 0.65rem;
      font-family: inherit;
      font-size: 0.86rem;
      margin-bottom: 0.55rem;
    }
    textarea {
      min-height: 76px;
      resize: vertical;
    }
    .record-list,
    .intent-list,
    .cycle-list {
      display: flex;
      flex-direction: column;
      gap: 0.65rem;
    }
    .item {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 0.75rem;
      background: #fcfcfd;
    }
    .item-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
      margin-bottom: 0.35rem;
    }
    .badge {
      display: inline-block;
      font-size: 0.7rem;
      font-weight: 700;
      padding: 0.12rem 0.45rem;
      border-radius: 999px;
      background: #e2e8f0;
      color: #334155;
    }
    .badge.agent {
      background: #dbeafe;
      color: #1e40af;
    }
    .badge.passed {
      background: #dcfce7;
      color: #166534;
    }
    .badge.resource-gap {
      background: #fef3c7;
      color: #92400e;
    }
    .badge.failed {
      background: #fee2e2;
      color: #991b1b;
    }
    .badge.coached {
      background: #ede9fe;
      color: #5b21b6;
    }
    .badge.cfos {
      background: #ffedd5;
      color: #9a3412;
    }
    .badge.desktop {
      background: #e0f2fe;
      color: #075985;
    }
    .meta {
      font-size: 0.75rem;
      color: #64748b;
      margin-top: 0.35rem;
      word-break: break-all;
    }
    pre {
      margin: 0.4rem 0 0;
      padding: 0.55rem;
      background: #f1f5f9;
      border-radius: 6px;
      font-size: 0.74rem;
      overflow-x: auto;
      white-space: pre-wrap;
    }
    .coach-box {
      background: #f5f3ff;
      border: 1px solid #c4b5fd;
      border-left: 4px solid #7c3aed;
      border-radius: 8px;
      padding: 0.85rem;
      margin: 0.75rem 0;
    }
    .coach-box h3 {
      margin: 0 0 0.35rem;
      font-size: 0.9rem;
      color: #5b21b6;
    }
    .coach-box p {
      margin: 0 0 0.6rem;
      font-size: 0.84rem;
      color: #3b0764;
    }
    .actions {
      display: flex;
      gap: 0.45rem;
      flex-wrap: wrap;
    }
    .empty {
      color: #64748b;
      font-size: 0.85rem;
      padding: 0.5rem 0;
    }
    .toast {
      font-size: 0.82rem;
      color: #166534;
      background: #dcfce7;
      padding: 0.4rem 0.75rem;
      border-radius: 6px;
    }
  `;g([f()],m.prototype,"records",2);g([f()],m.prototype,"intents",2);g([f()],m.prototype,"cycles",2);g([f()],m.prototype,"newRecordTitle",2);g([f()],m.prototype,"newRecordPayload",2);g([f()],m.prototype,"newIntentText",2);g([f()],m.prototype,"coachPrompt",2);g([f()],m.prototype,"editedWhat",2);g([f()],m.prototype,"busy",2);g([f()],m.prototype,"toast",2);m=g([ge("saitl-companion-app")],m);
