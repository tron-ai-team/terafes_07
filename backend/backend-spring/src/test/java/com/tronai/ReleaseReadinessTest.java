package com.tronai;

import com.tronai.ai.AiProvider;
import com.tronai.storage.ObjectStorageService;
import com.tronai.system.HealthController;
import com.tronai.tts.SpeechLanguageCapability;
import com.tronai.tts.SpeechSynthesisRouter;
import org.junit.jupiter.api.Test;
import javax.sql.DataSource;
import java.sql.Connection;
import java.util.Map;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class ReleaseReadinessTest {
    @Test
    void externalAiOutageDoesNotInvalidateHealthyRelease() throws Exception {
        DataSource database = mock(DataSource.class);
        Connection connection = mock(Connection.class);
        when(database.getConnection()).thenReturn(connection);
        when(connection.isValid(2)).thenReturn(true);
        ObjectStorageService storage = mock(ObjectStorageService.class);
        when(storage.isAvailable()).thenReturn(true);
        AiProvider ai = mock(AiProvider.class);
        HealthController controller = new HealthController(database, ai, null, null, null, null, storage, null, null);
        assertThat(controller.releaseReadiness().getStatusCode().value()).isEqualTo(200);
        verifyNoInteractions(ai);
        when(connection.isValid(2)).thenReturn(false);
        assertThat(controller.releaseReadiness().getStatusCode().value()).isEqualTo(503);
    }

    @Test
    void missingPersistenceIsNotReady() {
        HealthController controller = new HealthController(null, null, null, null, null, null, null, null, null);
        assertThat(controller.releaseReadiness().getStatusCode().value()).isEqualTo(503);
    }

    @Test
    void healthReportsTtsReachableWhenRouterSupportsCloudBilingualSpeech() throws Exception {
        DataSource database = mock(DataSource.class);
        Connection connection = mock(Connection.class);
        when(database.getConnection()).thenReturn(connection);
        when(connection.isValid(2)).thenReturn(true);
        SpeechSynthesisRouter router = mock(SpeechSynthesisRouter.class);
        when(router.capability("en")).thenReturn(
                new SpeechLanguageCapability("en", true, true, "gemini-algenib", "Gemini ok"));
        HealthController controller = new HealthController(
                database, null, null, null, null, null, router, null, null, null);
        Map<String, Object> body = controller.health().getBody();
        assertThat(body).isNotNull();
        assertThat(body.get("tts")).isEqualTo("reachable");
    }
}
