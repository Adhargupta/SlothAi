import { Router } from "express";
import { loginUser, logoutUser } from "../controller/auth.controller.js";

const authRoute = Router()

authRoute.post('/login',loginUser)
authRoute.post('/logout',logoutUser)
export default authRoute