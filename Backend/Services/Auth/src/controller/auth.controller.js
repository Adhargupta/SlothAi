import { getAuth } from 'firebase-admin/auth'
import { app } from '../config/firebse.js';
import { User } from '../model/user.model.js'
import redis from '../../../../Sharred/redis/redis.js';
import { randomUUID } from 'node:crypto';

// cookie-parser is not installed in this service, so read the session cookie by hand
const getSessionCookie = (req) => {
    const raw = req.headers.cookie || ''
    for (const part of raw.split(';')) {
        const [name, ...rest] = part.trim().split('=')
        if (name === 'session') return decodeURIComponent(rest.join('='))
    }
    return null
}

const loginUser = async(req,res)=>{
    try {
        const {token} = req.body
        if (!token) {
            return res.status(400).json({message: 'Token is required'})
        }
        const decoded = await getAuth(app).verifyIdToken(token)
        let user = await User.findOne({
            firebaseUID: decoded.uid
        })
        if (!user) {
            user = await User.create({
                username: decoded.name || decoded.email?.split('@')[0],   // email/password accounts have no display name
                avatar: decoded.picture || null,
                email: decoded.email,
                credits: 50,
                firebaseUID: decoded.uid,
            });
        }

        const sessionID = randomUUID()               // Creating Access token or session ID

        // When we login we are stroing the session in redis for fast data fetching
        await redis.set(
        `session:${sessionID}`,JSON.stringify({
            userId:user._id,
            name:user.username,
            email: user.email,
            credits: user.credits,
            totalCredits: user.totalCredits,
            plan: user.plan,
            planExpiresAt: user.planExpiresAt,
            avatar: user.avatar
        }),
        "EX", 7*24*60*60                                // expiry time
        );

        res.cookie("session",sessionID,{
            httpOnly: true,
            secure: false,                  // After deplyoing it is going to be true
            sameSite: 'strict',             // After deploying it is going to be None
            maxAge: 7*24*60*60*1000         // 7 days
        })
        return res.status(200).json({user})
        User.findByIdAndUpdate
    } catch (error) {
        console.error('login error:', error)
        return res.status(401).json({message: `login error ${error}`})
    }
}

const logoutUser = async (req, res) => {                    // Deleting session from cookies as well as from redis
  try {
    const sessionID = getSessionCookie(req);

    if (sessionID) {
      await redis.del(`session:${sessionID}`);
    }

    res.clearCookie("session", {
      httpOnly: true,
      secure: false, // true in production with HTTPS
      sameSite: "strict",
      path: "/",
    });

    return res.status(200).json({
      message: "Logout successful",
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      message: "Logout failed",
    });
  }
};


export {
    loginUser,
    logoutUser
}