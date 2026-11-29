package com.slot.app.data

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import java.util.concurrent.TimeUnit

/** Archives done tasks after 24h and deletes them after 30 days. */
class TaskMaintenanceWorker(
    context: Context,
    params: WorkerParameters,
) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val user = FirebaseAuth.getInstance().currentUser ?: return Result.success()

        return try {
            val repository = SlotRepository(FirebaseFirestore.getInstance(), user.uid)
            repository.ensureTaskStats()
            repository.runTaskMaintenance()
            Result.success()
        } catch (cause: Exception) {
            android.util.Log.e("Slot", "Task maintenance failed", cause)
            Result.retry()
        }
    }

    companion object {
        const val NAME = "slot-task-maintenance"

        fun enqueue(context: Context) {
            val request = PeriodicWorkRequestBuilder<TaskMaintenanceWorker>(24, TimeUnit.HOURS)
                .setInitialDelay(1, TimeUnit.HOURS)
                .build()

            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                request,
            )
        }
    }
}
