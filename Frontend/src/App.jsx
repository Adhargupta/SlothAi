
import Hero from "./page/Hero";
function App() {
  // const handleLogin = async (token) => {
  //   try {
  //     const response = await api.post("/auth/api/login", {
  //       token: token,
  //     });

  //     console.log("Backend response:", response.data);
  //     toast.success("Successfully logged in!");
  //   } catch (error) {
  //     console.error(
  //       "Handle login error:",
  //       error.response?.data || error.message
  //     );

  //     toast.error("Backend login failed");
  //   }
  // };

  // const googleLogin = async () => {
  //   try {
  //     const res = await signInWithPopup(
  //       auth,
  //       googleAuthProvider
  //     );

  //     // Get the actual Firebase ID token
  //     const token = await res.user.getIdToken();

  //     // Send the token to your backend
  //     await handleLogin(token);
  //   } catch (error) {
  //     console.error("Google login error:", error);
  //     toast.error("Something went wrong");
  //   }
  // };

  return (
    // <div className="flex justify-center items-center h-screen">
    //   <Toaster
    //     theme="dark"
    //     richColors
    //     closeButton
    //     position="top-right"
    //   />

    //   <button
    //     onClick={googleLogin}
    //     className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition"
    //   >
    //     Login with Google
    //   </button>
    // </div>
    // <Home/>
    <Hero/>
  );
}

export default App;
