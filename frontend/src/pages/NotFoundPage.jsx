import React from 'react';
import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { Button, Card, EmptyState } from '../components/ui';

export default function NotFoundPage() {
  return (
    <Card className="mt-6">
      <EmptyState
        icon={Compass}
        title="Page not found"
        description="The page you’re looking for doesn’t exist or has moved."
        action={
          <Button as={Link} to="/" variant="primary" size="sm">
            Go to overview
          </Button>
        }
      />
    </Card>
  );
}
