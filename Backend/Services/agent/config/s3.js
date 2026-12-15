import { S3 } from "@aws-sdk/client-s3";

export const s3 = new S3({ 
    region: process.env.AWS_REGION,
    credentials:{
        accessKeyId:process.env.AWS_ACCESS_KEY,
        secretAccessKey:process.env.SECRET_ACCESS_KEY
        
    }
 });
