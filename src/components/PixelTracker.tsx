import { useEffect } from 'react';

interface PixelTrackerProps {
  facebookPixelId?: string;
  tiktokPixelId?: string;
  snapchatPixelId?: string;
  googlePixelId?: string;
}

/**
 * Injects tracking pixel scripts into the page head.
 * Each pixel fires a PageView event on mount.
 */
export function PixelTracker({
  facebookPixelId,
  tiktokPixelId,
  snapchatPixelId,
  googlePixelId,
}: PixelTrackerProps) {
  useEffect(() => {
    const scripts: HTMLScriptElement[] = [];

    // Facebook Pixel
    if (facebookPixelId?.trim()) {
      const fbScript = document.createElement('script');
      fbScript.innerHTML = `
        !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
        n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
        n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
        t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}
        (window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
        fbq('init','${facebookPixelId.trim()}');
        fbq('track','PageView');
      `;
      document.head.appendChild(fbScript);
      scripts.push(fbScript);

      const noscript = document.createElement('noscript');
      const img = document.createElement('img');
      img.height = 1;
      img.width = 1;
      img.style.display = 'none';
      img.src = `https://www.facebook.com/tr?id=${facebookPixelId.trim()}&ev=PageView&noscript=1`;
      noscript.appendChild(img);
      document.body.appendChild(noscript);
    }

    // TikTok Pixel
    if (tiktokPixelId?.trim()) {
      const ttScript = document.createElement('script');
      ttScript.innerHTML = `
        !function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];
        ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie"];
        ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};
        for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);
        ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e};
        ttq.load=function(e,n){var i="https://analytics.tiktok.com/i18n/pixel/events.js";
        ttq._i=ttq._i||{};ttq._i[e]=[];ttq._i[e]._u=i;ttq._t=ttq._t||{};ttq._t[e]=+new Date;
        ttq._o=ttq._o||{};ttq._o[e]=n||{};var o=document.createElement("script");
        o.type="text/javascript";o.async=!0;o.src=i+"?sdkid="+e+"&lib="+t;
        var a=document.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};
        ttq.load('${tiktokPixelId.trim()}');
        ttq.page();
        }(window,document,'ttq');
      `;
      document.head.appendChild(ttScript);
      scripts.push(ttScript);
    }

    // Snapchat Pixel
    if (snapchatPixelId?.trim()) {
      const snapScript = document.createElement('script');
      snapScript.innerHTML = `
        (function(e,t,n){if(e.snaptr)return;var a=e.snaptr=function(){a.handleRequest?
        a.handleRequest.apply(a,arguments):a.queue.push(arguments)};a.queue=[];
        var s='script';r=t.createElement(s);r.async=!0;r.src=n;
        var u=t.getElementsByTagName(s)[0];u.parentNode.insertBefore(r,u);
        })(window,document,'https://sc-static.net/scevent.min.js');
        snaptr('init','${snapchatPixelId.trim()}',{});
        snaptr('track','PAGE_VIEW');
      `;
      document.head.appendChild(snapScript);
      scripts.push(snapScript);
    }

    // Google Analytics (GA4 / gtag)
    if (googlePixelId?.trim()) {
      const gaLoader = document.createElement('script');
      gaLoader.async = true;
      gaLoader.src = `https://www.googletagmanager.com/gtag/js?id=${googlePixelId.trim()}`;
      document.head.appendChild(gaLoader);
      scripts.push(gaLoader);

      const gaInit = document.createElement('script');
      gaInit.innerHTML = `
        window.dataLayer=window.dataLayer||[];
        function gtag(){dataLayer.push(arguments);}
        gtag('js',new Date());
        gtag('config','${googlePixelId.trim()}');
      `;
      document.head.appendChild(gaInit);
      scripts.push(gaInit);
    }

    return () => {
      scripts.forEach(s => s.remove());
    };
  }, [facebookPixelId, tiktokPixelId, snapchatPixelId, googlePixelId]);

  return null;
}
