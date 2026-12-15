import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { s3 } from "../config/s3.js";
import { GetObjectCommand } from "@aws-sdk/client-s3";

// Returns a temporary link to a private S3 file.
// expiresIn   = seconds the link works (max 7 days with IAM user keys).
// downloadName = if given, the browser downloads the file instead of opening it.
export const getFromS3 = async (filename, expiresIn = 600, downloadName) => {
    return await getSignedUrl(
        s3,
        new GetObjectCommand({
            Bucket: process.env.AWS_BUCKET_NAME,
            Key: filename,
            ...(downloadName && {
                ResponseContentDisposition: `attachment; filename="${downloadName}"`,
            }),
        }),
        { expiresIn }   // was `expiresId` (typo), so the option was ignored
    )
}
