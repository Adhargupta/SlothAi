import { Router } from "express";
import { getPlans, createOrder, verifyPayment } from "../controller/payment.controller.js";

const paymentRouter = Router()

paymentRouter.get('/plans',getPlans)
paymentRouter.post('/createOrder',createOrder)
paymentRouter.post('/verifyPayment',verifyPayment)

export default paymentRouter
