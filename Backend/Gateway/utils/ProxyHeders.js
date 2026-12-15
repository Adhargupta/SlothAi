import proxy from "express-http-proxy";

export const ProxyHeader = (serviceUrl) => {
  console.log("CHAT SERVICE URL:", serviceUrl);
  return proxy(serviceUrl, {

    // Outgoing request ke options modify karne ke liye
    proxyReqOptDecorator: (proxyReqOpts, srcReq) => {
      console.log("Proxy decorator reached");
      console.log("User:", srcReq.user);
      // Check karo ki user authenticated hai ya nahi
      if (srcReq.user) {

        // User ki ID outgoing request ke header mein add karo
        proxyReqOpts.headers["x-user-id"] = srcReq.user.userId;
      }

      // Modified request options return karo
      return proxyReqOpts;
    },
  });
};
